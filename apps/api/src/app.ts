import cors from 'cors';
import express, { type Express, type RequestHandler } from 'express';
import helmet from 'helmet';
import { requireUser } from './middleware/auth.middleware.js';
import { errorHandler, notFound } from './middleware/error.middleware.js';
import { apiRoutes, publicRoutes } from './routes/index.js';
import { createServices } from './services/index.js';
import type { Deps } from './types/domain.js';

export interface AppOptions {
  webOrigin: string;
  /** Middlewares executes avant l'authentification (ex. clerkMiddleware en production). */
  preAuth?: RequestHandler[];
}

/**
 * Couches : routes (URL + permission) → controllers (requête/réponse HTTP)
 * → services (règles métier) → repositories (accès Supabase).
 */
export function createApp(options: AppOptions, deps: Deps): Express {
  const services = createServices(deps);
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: options.webOrigin }));
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Routes publiques (visiteurs acceptés) d'abord, puis tout le reste exige une connexion.
  app.use('/api', ...(options.preAuth ?? []), publicRoutes(services), requireUser(services.users), apiRoutes(services));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
