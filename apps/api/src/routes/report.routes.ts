import { Router } from 'express';
import { reportController } from '../controllers/report.controller.js';
import { requirePermission } from '../middleware/auth.middleware.js';
import type { Services } from '../services/index.js';

/** Signalements (US21 ; traitement par l'administration : US22, voir admin.routes). */
export function reportRoutes(services: Services): Router {
  const router = Router();
  const reports = reportController(services);

  router.post('/reports', requirePermission('report:create'), reports.create); // US21

  return router;
}
