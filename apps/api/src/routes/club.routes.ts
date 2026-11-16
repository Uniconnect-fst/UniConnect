import { Router } from 'express';
import { postController } from '../controllers/post.controller.js';
import { optionalUser } from '../middleware/auth.middleware.js';
import type { Services } from '../services/index.js';

/** Contenus d'un club tels que les voit l'utilisateur, connecté ou non (page du club, US04). */
export function clubRoutes(services: Services): Router {
  const router = Router();
  const posts = postController(services);

  router.get('/clubs/:clubId/posts', optionalUser(services.users), posts.listVisible); // US10 + US16

  return router;
}
