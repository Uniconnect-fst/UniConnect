import { Router } from 'express';
import { eventController } from '../controllers/event.controller.js';
import { optionalUser, requirePermission } from '../middleware/auth.middleware.js';
import type { Services } from '../services/index.js';

/** US05 : agenda et détail d'un événement, tels que les voit l'utilisateur, connecté ou non. */
export function eventRoutes(services: Services): Router {
  const router = Router();
  const events = eventController(services);

  router.get('/events', optionalUser(services.users), events.listUpcoming);
  router.get('/events/:eventId', optionalUser(services.users), events.getOne);

  return router;
}

/** US12 : inscription et désinscription à un événement (étudiants connectés). */
export function registrationRoutes(services: Services): Router {
  const router = Router();
  const events = eventController(services);
  const canRegister = requirePermission('event:register');

  router.post('/events/:eventId/registration', canRegister, events.register);
  router.delete('/events/:eventId/registration', canRegister, events.unregister);

  // US27 : liste d'attente d'un événement complet
  router.post('/events/:eventId/waitlist', canRegister, events.joinWaitlist);
  router.delete('/events/:eventId/waitlist', canRegister, events.leaveWaitlist);

  return router;
}
