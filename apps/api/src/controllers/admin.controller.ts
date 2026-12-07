import {
  adminUserQuerySchema,
  clubStatusSchema,
  createClubSchema,
  studentSearchSchema,
  updateUserSchema,
} from '@uniconnect/shared';
import type { RequestHandler } from 'express';
import { clubIdOf, uuidParam } from '../lib/params.js';
import type { Services } from '../services/index.js';

/** Espace administration : clubs (US17, US18), comptes (US19), chiffres clés (US23). */
export function adminController({ users, clubs, accounts, dashboard }: Pick<Services, 'users' | 'clubs' | 'accounts' | 'dashboard'>) {
  const searchStudents: RequestHandler = async (req, res) => {
    const { q } = studentSearchSchema.parse(req.query);
    res.json({ students: await users.searchStudents(q) });
  };

  const createClub: RequestHandler = async (req, res) => {
    const input = createClubSchema.parse(req.body);
    res.status(201).json({ club: await clubs.create(input, req.user!) });
  };

  const listClubs: RequestHandler = async (req, res) => {
    res.json({ clubs: await clubs.listSupervisedBy(req.user!) });
  };

  const setClubStatus: RequestHandler = async (req, res) => {
    const { clubId } = clubIdOf(req);
    const { isActive } = clubStatusSchema.parse(req.body);
    res.json({ club: await clubs.setActive(clubId, isActive, req.user!) });
  };

  const listUsers: RequestHandler = async (req, res) => {
    const { q } = adminUserQuerySchema.parse(req.query);
    res.json({ users: await accounts.list(q) });
  };

  const updateUser: RequestHandler = async (req, res) => {
    const userId = uuidParam(req, 'userId', 'Compte invalide');
    const patch = updateUserSchema.parse(req.body);
    res.json({ user: await accounts.update(req.user!, userId, patch) });
  };

  const getStats: RequestHandler = async (_req, res) => {
    res.json({ stats: await dashboard.get() });
  };

  return { searchStudents, createClub, listClubs, setClubStatus, listUsers, updateUser, getStats };
}
