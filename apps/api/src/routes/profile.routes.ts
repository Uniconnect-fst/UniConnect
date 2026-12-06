import { Router } from 'express';
import { profileController } from '../controllers/profile.controller.js';
import { requirePermission } from '../middleware/auth.middleware.js';
import type { Services } from '../services/index.js';

/** US24 : chaque étudiant consulte et modifie son propre profil. */
export function profileRoutes(services: Services): Router {
  const router = Router();
  const profile = profileController(services);
  const canEdit = requirePermission('profile:edit');
  router.get('/me/profile', canEdit, profile.get);
  router.put('/me/profile', canEdit, profile.update);
  return router;
}
