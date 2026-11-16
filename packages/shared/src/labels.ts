import type { ClubCategory, UserRole } from './enums.js';

/** Libellés affichés (français). Les valeurs techniques restent sans accent. */
export const USER_ROLE_LABELS: Record<UserRole, string> = {
  etudiant: 'Étudiant',
  enseignant: 'Enseignant',
  administrateur: 'Administrateur',
};

export const CLUB_CATEGORY_LABELS: Record<ClubCategory, string> = {
  sport: 'Sport',
  tech: 'Tech',
  arts: 'Arts',
  culture: 'Culture',
  social: 'Social et solidarité',
  science: 'Sciences',
  autre: 'Autre',
};