import { Module, OnApplicationShutdown } from '@nestjs/common';
import { AuthModule as BetterAuthModule } from '@thallesp/nestjs-better-auth';
import { auth } from './auth';
import { authDatabase } from './auth-database';

@Module({
  imports: [BetterAuthModule.forRoot({ auth, disableGlobalAuthGuard: true })],
  exports: [BetterAuthModule],
})
export class AuthModule implements OnApplicationShutdown {
  async onApplicationShutdown() {
    await authDatabase.end();
  }
}
