import { z } from 'zod';
import { HttpError } from './http-error.js';

const uuid = z.string().uuid();

/** Lit un identifiant uuid dans l'URL (`:clubId`, `:postId`…) ; 400 avec `message` s'il est invalide. */
export function uuidParam(req: { params?: Record<string, unknown> }, name: string, message: string): string {
  const parsed = uuid.safeParse(req.params?.[name]);
  if (!parsed.success) throw new HttpError(400, message, 'VALIDATION');
  return parsed.data;
}

/** Club ciblé par l'URL, sous la forme attendue par `requirePermission('club:manage', clubIdOf)`. */
export function clubIdOf(req: { params?: Record<string, unknown> }): { clubId: string } {
  return { clubId: uuidParam(req, 'clubId', 'Club invalide') };
}
