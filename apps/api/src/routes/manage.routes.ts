import { IMAGE_MAX_BYTES, IMAGE_TYPES } from '@uniconnect/shared';
import { Router, raw } from 'express';
import { clubController } from '../controllers/club.controller.js';
import { clubProfileController } from '../controllers/club-profile.controller.js';
import { eventController } from '../controllers/event.controller.js';
import { memberController } from '../controllers/member.controller.js';
import { membershipController } from '../controllers/membership.controller.js';
import { postController } from '../controllers/post.controller.js';
import { registrationController } from '../controllers/registration.controller.js';
import { statsController } from '../controllers/stats.controller.js';
import { clubIdOf } from '../lib/params.js';
import { requirePermission } from '../middleware/auth.middleware.js';
import type { Services } from '../services/index.js';

/** Espace « Gérer mon club » : actions réservées aux responsables du club et aux administrateurs. */
export function manageRoutes(services: Services): Router {
  const router = Router();
  const clubs = clubController(services);
  const clubProfile = clubProfileController(services);
  const memberships = membershipController(services);
  const members = memberController(services);
  const posts = postController(services);
  const events = eventController(services);
  const registrations = registrationController(services);
  const stats = statsController(services);
  const canManageClub = requirePermission('club:manage', clubIdOf);

  router.get('/manage/clubs', requirePermission('nav:gerer-club'), clubs.listManaged);

  // US15 : profil du club ; l'image est le corps de la requête, lu seulement après la vérification des droits.
  const readImage = raw({ type: [...IMAGE_TYPES], limit: IMAGE_MAX_BYTES });
  router.get('/manage/clubs/:clubId/profile', canManageClub, clubProfile.get);
  router.put('/manage/clubs/:clubId/profile', canManageClub, clubProfile.update);
  router.put('/manage/clubs/:clubId/images/:kind', canManageClub, readImage, clubProfile.setImage);
  router.delete('/manage/clubs/:clubId/images/:kind', canManageClub, clubProfile.removeImage);

  // US08 : demandes d'adhésion
  router.get('/manage/clubs/:clubId/requests', canManageClub, memberships.listPending);
  router.post('/manage/clubs/:clubId/requests/:requestId/decision', canManageClub, memberships.decide);

  // US09 : membres
  router.get('/manage/clubs/:clubId/members', canManageClub, members.list);
  router.post('/manage/clubs/:clubId/members/:memberId/promote', canManageClub, members.promote);
  router.delete('/manage/clubs/:clubId/members/:memberId', canManageClub, members.remove);

  // US10 : annonces
  router.get('/manage/clubs/:clubId/posts', canManageClub, posts.list);
  router.post('/manage/clubs/:clubId/posts', canManageClub, posts.create);
  router.put('/manage/clubs/:clubId/posts/:postId', canManageClub, posts.update);
  router.delete('/manage/clubs/:clubId/posts/:postId', canManageClub, posts.remove);

  // US11 : événements
  router.get('/manage/clubs/:clubId/events', canManageClub, events.list);
  router.post('/manage/clubs/:clubId/events', canManageClub, events.create);
  router.put('/manage/clubs/:clubId/events/:eventId', canManageClub, events.update);
  router.post('/manage/clubs/:clubId/events/:eventId/cancel', canManageClub, events.cancel);

  // US14 : inscrits d'un événement
  router.get('/manage/clubs/:clubId/events/:eventId/registrations', canManageClub, registrations.list);

  // US28 : statistiques du club
  router.get('/manage/clubs/:clubId/stats', canManageClub, stats.get);

  return router;
}
