import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { HttpError } from '../lib/http-error.js';

export const notFound: RequestHandler = (_req, _res, next) => next(new HttpError(404, 'Ressource introuvable', 'NOT_FOUND'));

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: { code: err.code ?? 'ERROR', message: err.message } });
    return;
  }
  if (err instanceof ZodError) {
    res.status(400).json({ error: { code: 'VALIDATION', message: 'Données invalides', details: err.issues } });
    return;
  }
  // Erreurs du lecteur de corps JSON (JSON mal formé, corps trop volumineux…) : erreur du client, pas du serveur.
  const status = (err as { status?: number }).status;
  if (status && status >= 400 && status < 500) {
    const message = status === 413 ? 'Requête trop volumineuse' : 'Requête invalide';
    res.status(status).json({ error: { code: 'BAD_REQUEST', message } });
    return;
  }
  console.error(err);
  res.status(500).json({ error: { code: 'INTERNAL', message: 'Erreur interne du serveur' } });
};
