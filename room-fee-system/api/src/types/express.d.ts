import type { Organization, User } from '@prisma/client';

declare global {
  namespace Express {
    interface Request {
      user?: User & { org: Organization | null };
    }
  }
}

export {};
