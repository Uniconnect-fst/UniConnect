import { Router } from 'express';
import type { Services } from '../services/index.js';
import { adminRoutes } from './admin.routes.js';
import { clubRoutes, studentRoutes } from './club.routes.js';
import { eventRoutes, registrationRoutes } from './event.routes.js';
import { manageRoutes } from './manage.routes.js';
import { meRoutes } from './me.routes.js';
import { notificationRoutes } from './notification.routes.js';
import { profileRoutes } from './profile.routes.js';
import { reportRoutes } from './report.routes.js';

/** Routes ouvertes aux visiteurs non connectés (l'utilisateur est lu s'il est connecté). */
export function publicRoutes(services: Services): Router {
  const router = Router();
  router.use(clubRoutes(services), eventRoutes(services));
  return router;
}

/** Toutes les routes authentifiées, montées sous `/api`. */
export function apiRoutes(services: Services): Router {
  const router = Router();
  router.use(
    meRoutes(),
    profileRoutes(services),
    studentRoutes(services),
    notificationRoutes(services),
    registrationRoutes(services),
    reportRoutes(services),
    adminRoutes(services),
    manageRoutes(services),
  );
  return router;
}
