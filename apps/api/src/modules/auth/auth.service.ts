import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { createHash, randomUUID } from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ChangePasswordDto, LoginDto, RegisterDto } from './dto';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService, private readonly jwt: JwtService) {}

  /** Creates a fresh access/refresh pair and the hash that must be stored for the refresh token. */
  private async mintTokens(user: { id: string; email: string; role: { name: string } }) {
    const role = user.role.name as 'ADMIN' | 'CUSTOMER';
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, email: user.email, role, type: 'access' },
      { secret: process.env.JWT_ACCESS_SECRET, expiresIn: process.env.JWT_ACCESS_TTL ?? '15m' },
    );
    const refreshToken = await this.jwt.signAsync(
      { sub: user.id, type: 'refresh', jti: randomUUID() },
      { secret: process.env.JWT_REFRESH_SECRET, expiresIn: `${process.env.JWT_REFRESH_TTL_DAYS ?? 30}d` },
    );
    return { accessToken, refreshToken, refreshHash: sha256(refreshToken) };
  }

  /** Used after login and registration: stores the new refresh hash unconditionally. */
  private async issueTokens(user: { id: string; email: string; role: { name: string } }): Promise<TokenPair> {
    const { accessToken, refreshToken, refreshHash } = await this.mintTokens(user);
    // Only the hash is stored; rotating replaces it, so a stolen old refresh token is rejected.
    await this.prisma.user.update({ where: { id: user.id }, data: { refreshTokenHash: refreshHash } });
    return { accessToken, refreshToken };
  }

  async register(dto: RegisterDto): Promise<TokenPair & { user: object }> {
    const email = dto.email.trim().toLowerCase();
    const exists = await this.prisma.user.findUnique({ where: { email } });
    if (exists) throw new ConflictException({ code: 'EMAIL_TAKEN', message: 'Email is already registered' });

    const customerRole = await this.prisma.role.findUniqueOrThrow({ where: { name: 'CUSTOMER' } });
    const user = await this.prisma.user.create({
      data: {
        email,
        passwordHash: await bcrypt.hash(dto.password, 12),
        roleId: customerRole.id,
        customerProfile: { create: { fullName: dto.fullName.trim(), phone: dto.phone } },
      },
      include: { role: true },
    });
    return { ...(await this.issueTokens(user)), user: this.publicUser(user) };
  }

  async login(dto: LoginDto): Promise<TokenPair & { user: object }> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.trim().toLowerCase() },
      include: { role: true },
    });
    // Same error for unknown email and wrong password, to avoid account enumeration.
    const ok = user && user.isActive && (await bcrypt.compare(dto.password, user.passwordHash));
    if (!user || !ok) throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' });
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    return { ...(await this.issueTokens(user)), user: this.publicUser(user) };
  }

  async refresh(refreshToken: string | undefined): Promise<TokenPair> {
    if (!refreshToken) throw new UnauthorizedException({ code: 'NO_REFRESH', message: 'Missing refresh token' });
    let payload: { sub: string; type: string };
    try {
      payload = await this.jwt.verifyAsync(refreshToken, { secret: process.env.JWT_REFRESH_SECRET });
    } catch {
      throw new UnauthorizedException({ code: 'REFRESH_INVALID', message: 'Invalid refresh token' });
    }
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub }, include: { role: true } });
    if (!user || !user.isActive || payload.type !== 'refresh' || user.refreshTokenHash !== sha256(refreshToken)) {
      // Reuse of a rotated token: revoke all sessions for that user.
      if (user) await this.prisma.user.update({ where: { id: user.id }, data: { refreshTokenHash: null } });
      throw new UnauthorizedException({ code: 'REFRESH_REVOKED', message: 'Refresh token revoked' });
    }
    // Rotation is conditional on the stored hash still being the presented token. If two requests
    // race with the same token, only one wins; the other is treated as reuse and revokes the session.
    const presentedHash = sha256(refreshToken);
    const next = await this.mintTokens(user);
    const rotated = await this.prisma.user.updateMany({
      where: { id: user.id, refreshTokenHash: presentedHash },
      data: { refreshTokenHash: next.refreshHash },
    });
    if (rotated.count === 0) {
      await this.prisma.user.updateMany({ where: { id: user.id }, data: { refreshTokenHash: null } });
      throw new UnauthorizedException({ code: 'REFRESH_REVOKED', message: 'Refresh token revoked' });
    }
    return { accessToken: next.accessToken, refreshToken: next.refreshToken };
  }

  async logout(userId: string): Promise<void> {
    await this.prisma.user.update({ where: { id: userId }, data: { refreshTokenHash: null } });
  }

  async changePassword(userId: string, dto: ChangePasswordDto): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await bcrypt.compare(dto.currentPassword, user.passwordHash))) {
      throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: 'Current password is incorrect' });
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await bcrypt.hash(dto.newPassword, 12), refreshTokenHash: null },
    });
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { role: true } });
    return this.publicUser(user);
  }

  publicUser(user: { id: string; email: string; role: { name: string } }) {
    return { id: user.id, email: user.email, role: user.role.name };
  }
}
