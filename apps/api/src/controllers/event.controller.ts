import { agendaQuerySchema, eventInputSchema } from '@uniconnect/shared';
import type { RequestHandler } from 'express';
import { clubIdOf, uuidParam } from '../lib/params.js';
import type { Services } from '../services/index.js';

const eventIdOf = (req: Parameters<RequestHandler>[0]) => uuidParam(req, 'eventId', 'Événement invalide');

/** US05 : agenda public ; US11 : événements d'un club (espace « Gérer mon club »). */
export function eventController({ events }: Pick<Services, 'events'>) {
  const list: RequestHandler = async (req, res) => {
    const { clubId } = clubIdOf(req);
    res.json({ events: await events.listByClub(clubId, req.user!) });
  };

  const create: RequestHandler = async (req, res) => {
    const { clubId } = clubIdOf(req);
    const input = eventInputSchema.parse(req.body);
    res.status(201).json({ event: await events.create(clubId, input) });
  };

  const update: RequestHandler = async (req, res) => {
    const { clubId } = clubIdOf(req);
    const eventId = eventIdOf(req);
    const input = eventInputSchema.parse(req.body);
    res.json({ event: await events.update(clubId, eventId, input, req.user!) });
  };

  const cancel: RequestHandler = async (req, res) => {
    const { clubId } = clubIdOf(req);
    res.json({ event: await events.cancel(clubId, eventIdOf(req), req.user!) });
  };

  /** US05 : agenda des événements à venir (visiteurs acceptés). */
  const listUpcoming: RequestHandler = async (req, res) => {
    const { page } = agendaQuerySchema.parse(req.query);
    res.json(await events.listUpcoming(req.user ?? null, page));
  };

  /** US05 : détail d'un événement (visiteurs acceptés). */
  const getOne: RequestHandler = async (req, res) => {
    res.json({ event: await events.getVisible(eventIdOf(req), req.user ?? null) });
  };

  return { list, create, update, cancel, listUpcoming, getOne };
}
