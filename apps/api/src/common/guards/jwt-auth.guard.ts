import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { AuthUser } from '../decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Verifies the Bearer access token, then re-reads the account from the database.
 * The token only proves identity and expiry. Whether the account is still active, and which role
 * it has now, come from the database on every request. A suspended user is rejected immediately,
 * and a demoted user loses the old role on the next request, not when the 15-minute token expires.
 * Attaches { id, role, email } to request.user.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService, private readonly prisma: PrismaService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : undefined;
    if (!token) throw new UnauthorizedException({ code: 'UNAUTHENTICATED', message: 'Missing access token' });

    let subject: string;
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; type: string }>(token, {
        secret: process.env.JWT_ACCESS_SECRET,
      });
      if (payload.type !== 'access' || !payload.sub) throw new Error('wrong token type');
      subject = payload.sub;
    } catch {
      throw new UnauthorizedException({ code: 'TOKEN_INVALID', message: 'Invalid or expired access token' });
    }

    const user = await this.prisma.user.findUnique({
      where: { id: subject },
      select: { id: true, email: true, isActive: true, role: { select: { name: true } } },
    });
    if (!user || !user.isActive) {
      throw new UnauthorizedException({ code: 'SESSION_REVOKED', message: 'This account is no longer active' });
    }
    req.user = { id: user.id, role: user.role.name as AuthUser['role'], email: user.email };
    return true;
  }
}
