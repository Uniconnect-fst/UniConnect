import type { CurrentUser } from '@uniconnect/shared';

declare global {
  namespace Express {
    interface Request {
      user?: CurrentUser;
    }
  }
}

export {};