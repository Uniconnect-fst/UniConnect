import { Router } from 'express';
import { postController } from '../controllers/post.controller.js';
import type { Services } from '../services/index.js';

/** Contenus d'un club tels que les voit l'utilisateur (page du club, US04). */
export function clubRoutes(services: Services): Router {
  const router = Router();
  const posts = postController(services);

  router.get('/clubs/:clubId/posts', posts.listVisible); // US10 + US16

  return router;
}
