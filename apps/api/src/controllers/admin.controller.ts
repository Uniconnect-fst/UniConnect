import { createClubSchema, studentSearchSchema } from '@uniconnect/shared';
import type { RequestHandler } from 'express';
import type { Services } from '../services/index.js';

/** US17 : administration des clubs. */
export function adminController({ users, clubs }: Pick<Services, 'users' | 'clubs'>) {
  const searchStudents: RequestHandler = async (req, res) => {
    const { q } = studentSearchSchema.parse(req.query);
    res.json({ students: await users.searchStudents(q) });
  };

  const createClub: RequestHandler = async (req, res) => {
    const input = createClubSchema.parse(req.body);
    res.status(201).json({ club: await clubs.create(input, req.user!.id) });
  };

  return { searchStudents, createClub };
}
