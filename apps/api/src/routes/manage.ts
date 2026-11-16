import { decideMembershipSchema, postInputSchema } from '@uniconnect/shared';
import { Router } from 'express';
import { z } from 'zod';
import { requirePermission } from '../auth/middleware.js';
import type { Deps } from '../domain.js';
import { HttpError } from '../lib/http-error.js';

const idParam = z.string().uuid();

/** Valide l'identifiant de club de l'URL (400 si ce n'est pas un uuid). */
function clubIdOf(req: Express.Request): { clubId: string } {
  const parsed = idParam.safeParse((req as { params?: Record<string, string> }).params?.['clubId']);
  if (!parsed.success) throw new HttpError(400, 'Club invalide', 'VALIDATION');
  return { clubId: parsed.data };
}

/** Espace « Gérer mon club » : actions réservées aux responsables du club et aux administrateurs. */
export function manageRouter(deps: Deps): Router {
  const router = Router();

  // Clubs gérés par l'utilisateur courant (sélecteur de la page « Gérer mon club »).
  router.get('/manage/clubs', requirePermission('nav:gerer-club'), async (req, res) => {
    res.json({ clubs: await deps.clubs.findByIds(req.user!.managedClubIds) });
  });

  // US08 : demandes d'adhésion en attente
  router.get('/manage/clubs/:clubId/requests', requirePermission('club:manage', clubIdOf), async (req, res) => {
    const { clubId } = clubIdOf(req);
    res.json({ requests: await deps.memberships.listPending(clubId) });
  });

  // US08 : accepter ou refuser une demande
  router.post(
    '/manage/clubs/:clubId/requests/:requestId/decision',
    requirePermission('club:manage', clubIdOf),
    async (req, res) => {
      const { clubId } = clubIdOf(req);
      const requestId = idParam.safeParse(req.params['requestId']);
      if (!requestId.success) throw new HttpError(400, 'Demande invalide', 'VALIDATION');
      const { decision } = decideMembershipSchema.parse(req.body);

      const result = await deps.memberships.decide(clubId, requestId.data, decision, req.user!.id);
      if (result === 'not_found') throw new HttpError(404, 'Demande introuvable', 'NOT_FOUND');
      if (result === 'already_decided') {
        throw new HttpError(409, 'Cette demande a déjà été traitée', 'ALREADY_DECIDED');
      }
      res.json({ request: result });
    },
  );

  // US10 : annonces du club
  const postIdOf = (req: { params: Record<string, unknown> }): string => {
    const parsed = idParam.safeParse(req.params['postId']);
    if (!parsed.success) throw new HttpError(400, 'Annonce invalide', 'VALIDATION');
    return parsed.data;
  };
  const postNotFound = () => new HttpError(404, 'Annonce introuvable', 'NOT_FOUND');

  router.get('/manage/clubs/:clubId/posts', requirePermission('club:manage', clubIdOf), async (req, res) => {
    const { clubId } = clubIdOf(req);
    res.json({ posts: await deps.posts.listByClub(clubId) });
  });

  router.post('/manage/clubs/:clubId/posts', requirePermission('club:manage', clubIdOf), async (req, res) => {
    const { clubId } = clubIdOf(req);
    const input = postInputSchema.parse(req.body);
    res.status(201).json({ post: await deps.posts.create(clubId, req.user!.id, input) });
  });

  router.put('/manage/clubs/:clubId/posts/:postId', requirePermission('club:manage', clubIdOf), async (req, res) => {
    const { clubId } = clubIdOf(req);
    const postId = postIdOf(req);
    const input = postInputSchema.parse(req.body);
    const post = await deps.posts.update(clubId, postId, input);
    if (post === 'not_found') throw postNotFound();
    res.json({ post });
  });

  router.delete('/manage/clubs/:clubId/posts/:postId', requirePermission('club:manage', clubIdOf), async (req, res) => {
    const { clubId } = clubIdOf(req);
    if (!(await deps.posts.delete(clubId, postIdOf(req)))) throw postNotFound();
    res.status(204).end();
  });

  return router;
}
