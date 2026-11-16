import { Router } from 'express';
import { getMe } from '../controllers/me.controller.js';

export function meRoutes(): Router {
  const router = Router();
  router.get('/me', getMe);
  return router;
}
