import { Router } from 'express';
import { notificationController } from '../controllers/notification.controller.js';
import { requirePermission } from '../middleware/auth.middleware.js';
import type { Services } from '../services/index.js';

/** US25 : notifications dans l'application. */
export function notificationRoutes(services: Services): Router {
  const router = Router();
  router.get('/me/notifications', requirePermission('notifications:read'), notificationController(services).list);
  return router;
}
