import type { StudentDetails } from '@uniconnect/shared';

/** Code Postgres renvoyé par Supabase quand une contrainte d'unicité est violée. */
export const UNIQUE_VIOLATION = '23505';

/** Étudiant joint par `user_id` (memberships a deux clés vers users : user_id et decided_by). */
export const STUDENT_EMBED = 'student:users!user_id(id,email,first_name,last_name,filiere,niveau,bio,avatar_url)';

export interface PersonRow {
  id: string;
  first_name: string;
  last_name: string;
}

export interface StudentRow extends PersonRow {
  email: string;
  filiere: string | null;
  niveau: string | null;
  bio: string | null;
  avatar_url: string | null;
}

export type Person = { id: string; firstName: string; lastName: string };

export const toPerson = (row: PersonRow | null): Person | null =>
  row ? { id: row.id, firstName: row.first_name, lastName: row.last_name } : null;

export const toStudent = (row: StudentRow): StudentDetails => ({
  id: row.id,
  email: row.email,
  firstName: row.first_name,
  lastName: row.last_name,
  filiere: row.filiere,
  niveau: row.niveau,
  bio: row.bio,
  avatarUrl: row.avatar_url,
});
