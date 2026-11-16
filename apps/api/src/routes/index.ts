import { Router } from 'express';
import type { Services } from '../services/index.js';
import { adminRoutes } from './admin.routes.js';
import { clubRoutes } from './club.routes.js';
import { manageRoutes } from './manage.routes.js';
import { meRoutes } from './me.routes.js';
import { reportRoutes } from './report.routes.js';

/** Toutes les routes authentifiées, montées sous `/api`. */
export function apiRoutes(services: Services): Router {
  const router = Router();
  router.use(meRoutes(), clubRoutes(services), reportRoutes(services), adminRoutes(services), manageRoutes(services));
  return router;
}
