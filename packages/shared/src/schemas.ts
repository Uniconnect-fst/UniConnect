import { z } from 'zod';
import { CLUB_CATEGORIES } from './enums.js';

export const createClubSchema = z.object({
  name: z.string().trim().min(2, 'Nom trop court').max(80, 'Nom trop long'),
  description: z.string().trim().max(2000).default(''),
  category: z.enum(CLUB_CATEGORIES),
  responsableId: z.string().uuid('Responsable invalide'),
});
export type CreateClubInput = z.infer<typeof createClubSchema>;

export const studentSearchSchema = z.object({
  q: z.string().trim().max(100).default(''),
});

/** US08 : décision du responsable sur une demande d'adhésion. */
export const MEMBERSHIP_DECISIONS = ['accepte', 'refuse'] as const;
export const decideMembershipSchema = z.object({
  decision: z.enum(MEMBERSHIP_DECISIONS),
});
export type DecideMembershipInput = z.infer<typeof decideMembershipSchema>;

/** "Club Robotique" -> "club-robotique" (accents retires, URL lisible). */
export function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
}