import { Router } from 'express';
import { adminController } from '../controllers/admin.controller.js';
import { requirePermission } from '../middleware/auth.middleware.js';
import type { Services } from '../services/index.js';

/** Espace administration. */
export function adminRoutes(services: Services): Router {
  const router = Router();
  const admin = adminController(services);

  router.get('/admin/students', requirePermission('user:search'), admin.searchStudents); // US17
  router.post('/admin/clubs', requirePermission('club:create'), admin.createClub); // US17

  return router;
}
