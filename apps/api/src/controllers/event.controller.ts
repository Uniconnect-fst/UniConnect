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

  /** US05 + US29 : agenda des événements à venir, filtrable (visiteurs acceptés). */
  const listUpcoming: RequestHandler = async (req, res) => {
    const query = agendaQuerySchema.parse(req.query);
    res.json(await events.listUpcoming(req.user ?? null, query));
  };

  /** US05 : détail d'un événement (visiteurs acceptés). */
  const getOne: RequestHandler = async (req, res) => {
    res.json(await events.getDetail(eventIdOf(req), req.user ?? null));
  };

  /** US12 : inscription de l'étudiant connecté. */
  const register: RequestHandler = async (req, res) => {
    res.status(201).json(await events.register(eventIdOf(req), req.user!));
  };

  /** US12 : désinscription de l'étudiant connecté. */
  const unregister: RequestHandler = async (req, res) => {
    res.json(await events.unregister(eventIdOf(req), req.user!));
  };

  /** US27 : entrée de l'étudiant connecté dans la liste d'attente. */
  const joinWaitlist: RequestHandler = async (req, res) => {
    res.status(201).json(await events.joinWaitlist(eventIdOf(req), req.user!));
  };

  /** US27 : sortie de la liste d'attente. */
  const leaveWaitlist: RequestHandler = async (req, res) => {
    res.json(await events.leaveWaitlist(eventIdOf(req), req.user!));
  };

  return { list, create, update, cancel, listUpcoming, getOne, register, unregister, joinWaitlist, leaveWaitlist };
}
