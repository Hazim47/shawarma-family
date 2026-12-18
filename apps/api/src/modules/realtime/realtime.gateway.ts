import { Logger, OnModuleInit } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { PrismaService } from '../../common/prisma/prisma.service';
import { normalizePhone } from '../../common/utils/phone';
import { RealtimeService } from './realtime.service';

const ORIGIN = (process.env.WEB_ORIGIN ?? 'http://localhost:3000').split(',');

/** How often an admin socket re-reads its account. A suspension or demotion takes effect within this window. */
export const ADMIN_RECHECK_MS = 60_000;
/** Customers may try to prove an order (number + phone) this many times per window, per connection. */
export const SUBSCRIBE_WINDOW_MS = 60_000;
export const SUBSCRIBE_MAX_ATTEMPTS = 10;
/** Order numbers look like SF-260608-4821. Anything else is rejected before touching the database. */
const ORDER_NUMBER_RE = /^SF-\d{6}-\d{4}$/;
const MAX_TIMER_MS = 2_147_483_647; // setTimeout limit in Node

interface SocketState {
  expiryTimer?: NodeJS.Timeout;
  recheckTimer?: NodeJS.Timeout;
  subscribeAttempts?: number[];
}

@WebSocketGateway({ cors: { origin: ORIGIN, credentials: true }, namespace: '/' })
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect, OnModuleInit {
  @WebSocketServer() server!: Server;
  private readonly logger = new Logger('Realtime');

  constructor(
    private readonly realtime: RealtimeService,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  onModuleInit() {
    this.realtime.attach(this.server);
  }

  /**
   * Anonymous sockets (customers) connect without a token and only receive order events they subscribe to.
   * A socket that presents a token must prove it is an active ADMIN account, or it is disconnected.
   * Admin sockets are dropped when the token expires, and their account is re-read every minute.
   */
  async handleConnection(client: Socket) {
    const token = (client.handshake.auth as { token?: unknown } | undefined)?.token;
    if (token === undefined || token === null || token === '') return;
    if (typeof token !== 'string') return this.reject(client, 'TOKEN_INVALID');

    const admin = await this.verifyAdminToken(token);
    if (!admin) return this.reject(client, 'TOKEN_INVALID');

    // The socket may have been closed while the database check was running.
    if (!client.connected) return;

    client.join('admins');
    const state = client.data as SocketState;
    const untilExpiry = Math.min(Math.max(admin.expiresAt - Date.now(), 0), MAX_TIMER_MS);
    state.expiryTimer = setTimeout(() => this.reject(client, 'TOKEN_EXPIRED'), untilExpiry);
    state.recheckTimer = setInterval(async () => {
      try {
        if (!(await this.isActiveAdmin(admin.userId))) this.reject(client, 'SESSION_REVOKED');
      } catch {
        // Fail closed: if the account cannot be confirmed, the admin socket is dropped.
        this.reject(client, 'SESSION_REVOKED');
      }
    }, ADMIN_RECHECK_MS);
  }

  handleDisconnect(client: Socket) {
    this.clearTimers(client);
  }

  /** Customers subscribe to one order by proving both its number and phone. */
  @SubscribeMessage('order:subscribe')
  async subscribe(@ConnectedSocket() client: Socket, @MessageBody() body: { orderNumber?: unknown; phone?: unknown }) {
    if (!this.allowSubscribeAttempt(client)) return { ok: false, code: 'RATE_LIMITED' };

    const orderNumber = typeof body?.orderNumber === 'string' ? body.orderNumber.trim().toUpperCase() : '';
    const phone = typeof body?.phone === 'string' ? normalizePhone(body.phone) : '';
    if (!ORDER_NUMBER_RE.test(orderNumber) || phone.length < 7 || phone.length > 15) return { ok: false };

    const order = await this.prisma.order.findUnique({ where: { orderNumber } });
    // The same answer for a missing order and a wrong phone, so attempts cannot tell them apart.
    if (!order || order.trackingPhone !== phone) return { ok: false };
    await client.join(`order:${order.id}`);
    return { ok: true };
  }

  private allowSubscribeAttempt(client: Socket): boolean {
    const state = client.data as SocketState;
    const now = Date.now();
    const recent = (state.subscribeAttempts ?? []).filter((t) => now - t < SUBSCRIBE_WINDOW_MS);
    if (recent.length >= SUBSCRIBE_MAX_ATTEMPTS) {
      state.subscribeAttempts = recent;
      return false;
    }
    recent.push(now);
    state.subscribeAttempts = recent;
    return true;
  }

  private async verifyAdminToken(token: string): Promise<{ userId: string; expiresAt: number } | null> {
    let payload: { sub?: string; type?: string; exp?: number };
    try {
      payload = await this.jwt.verifyAsync(token, { secret: process.env.JWT_ACCESS_SECRET });
    } catch {
      this.logger.debug('Rejected socket with an invalid token');
      return null;
    }
    if (payload.type !== 'access' || !payload.sub || !payload.exp) return null;
    if (!(await this.isActiveAdmin(payload.sub))) return null;
    return { userId: payload.sub, expiresAt: payload.exp * 1000 };
  }

  /** The role claim in the token is ignored: role and status are read from the database. */
  private async isActiveAdmin(userId: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { isActive: true, role: { select: { name: true } } },
    });
    return !!user && user.isActive && user.role.name === 'ADMIN';
  }

  private reject(client: Socket, code: string) {
    this.clearTimers(client);
    client.emit('auth:error', { code });
    client.disconnect(true);
  }

  private clearTimers(client: Socket) {
    const state = client.data as SocketState;
    if (state.expiryTimer) clearTimeout(state.expiryTimer);
    if (state.recheckTimer) clearInterval(state.recheckTimer);
    state.expiryTimer = undefined;
    state.recheckTimer = undefined;
  }
}
