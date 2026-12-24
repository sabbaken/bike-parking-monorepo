import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { BikeParkingSession } from '../auth/auth';

@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const { session } = context
      .switchToHttp()
      .getRequest<{ session?: BikeParkingSession }>();
    if (session?.user.role !== 'admin' || session.user.status !== 'active') {
      throw new ForbiddenException({ code: 'ADMIN_REQUIRED' });
    }
    return true;
  }
}
