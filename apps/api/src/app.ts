import cors from 'cors';
import express, { type Express, type RequestHandler } from 'express';
import helmet from 'helmet';
import { requireUser } from './auth/middleware.js';
import type { Deps } from './domain.js';
import { errorHandler, notFound } from './lib/http-error.js';
import { adminRouter } from './routes/admin.js';
import { manageRouter } from './routes/manage.js';
import { meRouter } from './routes/me.js';

export interface AppOptions {
  webOrigin: string;
  /** Middlewares executes avant l'authentification (ex. clerkMiddleware en production). */
  preAuth?: RequestHandler[];
}

export function createApp(options: AppOptions, deps: Deps): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: options.webOrigin }));
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api', ...(options.preAuth ?? []), requireUser(deps), meRouter(), adminRouter(deps), manageRouter(deps));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}