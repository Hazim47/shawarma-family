import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

/**
 * Makes JwtService available to every module. Guards such as JwtAuthGuard are instantiated in the
 * context of the controller's module, so each module that uses them needs JwtService to be resolvable.
 */
@Global()
@Module({
  imports: [JwtModule.register({})],
  exports: [JwtModule],
})
export class AppJwtModule {}
