import { postInputSchema } from '@uniconnect/shared';
import type { RequestHandler } from 'express';
import { clubIdOf, uuidParam } from '../lib/params.js';
import type { Services } from '../services/index.js';

const postIdOf = (req: Parameters<RequestHandler>[0]) => uuidParam(req, 'postId', 'Annonce invalide');

/** US10 : annonces d'un club (espace « Gérer mon club »). */
export function postController({ posts }: Pick<Services, 'posts'>) {
  const list: RequestHandler = async (req, res) => {
    const { clubId } = clubIdOf(req);
    res.json({ posts: await posts.listByClub(clubId, req.user!) });
  };

  const create: RequestHandler = async (req, res) => {
    const { clubId } = clubIdOf(req);
    const input = postInputSchema.parse(req.body);
    res.status(201).json({ post: await posts.create(clubId, req.user!.id, input) });
  };

  const update: RequestHandler = async (req, res) => {
    const { clubId } = clubIdOf(req);
    const postId = postIdOf(req);
    const input = postInputSchema.parse(req.body);
    res.json({ post: await posts.update(clubId, postId, input, req.user!) });
  };

  const remove: RequestHandler = async (req, res) => {
    const { clubId } = clubIdOf(req);
    await posts.delete(clubId, postIdOf(req), req.user!);
    res.status(204).end();
  };

  /** US16 : annonces d'un club telles que l'utilisateur a le droit de les voir. */
  const listVisible: RequestHandler = async (req, res) => {
    const { clubId } = clubIdOf(req);
    res.json({ posts: await posts.listVisible(clubId, req.user ?? null) });
  };

  return { list, listVisible, create, update, remove };
}
