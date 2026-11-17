import { clubDirectoryQuerySchema, membershipRequestSchema } from '@uniconnect/shared';
import type { RequestHandler } from 'express';
import { HttpError } from '../lib/http-error.js';
import { clubIdOf } from '../lib/params.js';
import type { Services } from '../services/index.js';

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** US03, US04, US06 : pages publiques ; US07, US13 : adhésions et espace de l'étudiant. */
export function directoryController({ directory, students }: Pick<Services, 'directory' | 'students'>) {
  const listClubs: RequestHandler = async (req, res) => {
    const query = clubDirectoryQuerySchema.parse(req.query);
    res.json({ clubs: await directory.listClubs(req.user ?? null, query) });
  };

  const getPage: RequestHandler = async (req, res) => {
    const slug = String(req.params['slug'] ?? '');
    if (!SLUG.test(slug)) throw new HttpError(404, 'Club introuvable', 'NOT_FOUND');
    res.json(await directory.getPage(slug, req.user ?? null));
  };

  const home: RequestHandler = async (_req, res) => {
    res.json(await directory.home());
  };

  const requestMembership: RequestHandler = async (req, res) => {
    const { clubId } = clubIdOf(req);
    const { message } = membershipRequestSchema.parse(req.body ?? {});
    res.status(201).json({ membership: await students.requestMembership(clubId, req.user!, message) });
  };

  const withdraw: RequestHandler = async (req, res) => {
    const { clubId } = clubIdOf(req);
    res.json(await students.withdraw(clubId, req.user!));
  };

  const space: RequestHandler = async (req, res) => {
    res.json(await students.space(req.user!));
  };

  return { listClubs, getPage, home, requestMembership, withdraw, space };
}