import { Router } from 'express';
import { directoryController } from '../controllers/directory.controller.js';
import { postController } from '../controllers/post.controller.js';
import { optionalUser, requirePermission } from '../middleware/auth.middleware.js';
import type { Services } from '../services/index.js';

/** Clubs tels que les voit l'utilisateur, connecté ou non : accueil, annuaire, page d'un club. */
export function clubRoutes(services: Services): Router {
  const router = Router();
  const posts = postController(services);
  const directory = directoryController(services);
  const viewer = optionalUser(services.users);

  router.get('/home', directory.home); // US06
  router.get('/clubs', viewer, directory.listClubs); // US03
  router.get('/clubs/by-slug/:slug', viewer, directory.getPage); // US04
  router.get('/clubs/:clubId/posts', viewer, posts.listVisible); // US10 + US16

  return router;
}

/** US07 : demande d'adhésion, annulation, départ du club ; US13 : Mon espace (étudiants connectés). */
export function studentRoutes(services: Services): Router {
  const router = Router();
  const directory = directoryController(services);
  const canRequest = requirePermission('membership:request');

  router.post('/clubs/:clubId/membership', canRequest, directory.requestMembership);
  router.delete('/clubs/:clubId/membership', canRequest, directory.withdraw);
  router.get('/me/space', requirePermission('nav:mon-espace'), directory.space);

  return router;
}