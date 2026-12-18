import { Injectable } from '@nestjs/common';
import { Server } from 'socket.io';

/** Thin wrapper so services can emit events without depending on the gateway's lifecycle. */
@Injectable()
export class RealtimeService {
  private server: Server | null = null;

  attach(server: Server) {
    this.server = server;
  }

  /** Admin room: order and notification events. */
  emitAdmin(event: string, payload: unknown) {
    this.server?.to('admins').emit(event, payload);
  }

  /** Customer room: only clients that proved order number + phone are joined to this room. */
  emitOrder(orderId: string, payload: unknown) {
    this.server?.to(`order:${orderId}`).emit('order:updated', payload);
  }
}
