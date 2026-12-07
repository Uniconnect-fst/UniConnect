import { Router } from 'express';
import { adminController } from '../controllers/admin.controller.js';
import { reportController } from '../controllers/report.controller.js';
import { requirePermission } from '../middleware/auth.middleware.js';
import type { Services } from '../services/index.js';

/** Espace administration ; US20 : les enseignants y créent et supervisent les clubs officiels. */
export function adminRoutes(services: Services): Router {
  const router = Router();
  const admin = adminController(services);
  const reports = reportController(services);

  router.get('/admin/students', requirePermission('user:search'), admin.searchStudents); // US17
  router.post('/admin/clubs', requirePermission('club:create'), admin.createClub); // US17
  router.get('/admin/clubs', requirePermission('club:toggle'), admin.listClubs); // US18 + US20
  router.get('/admin/stats', requirePermission('stats:view'), admin.getStats); // US23
  router.get('/admin/users', requirePermission('user:manage'), admin.listUsers); // US19
  router.patch('/admin/users/:userId', requirePermission('user:manage'), admin.updateUser); // US19
  router.patch('/admin/clubs/:clubId/status', requirePermission('club:toggle'), admin.setClubStatus); // US18
  router.get('/admin/reports', requirePermission('report:handle'), reports.listOpen); // US22
  router.post('/admin/reports/:reportId/decision', requirePermission('report:handle'), reports.decide); // US22

  return router;
}
