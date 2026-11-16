import type { ClubCategory, MembershipRole, UserRole, Visibility } from './enums.js';

/** Libellés affichés (français). Les valeurs techniques restent sans accent. */
export const USER_ROLE_LABELS: Record<UserRole, string> = {
  etudiant: 'Étudiant',
  enseignant: 'Enseignant',
  administrateur: 'Administrateur',
};

export const MEMBERSHIP_ROLE_LABELS: Record<MembershipRole, string> = {
  membre: 'Membre',
  responsable: 'Responsable',
};

export const VISIBILITY_LABELS: Record<Visibility, string> = {
  public: 'Public',
  membres: 'Membres uniquement',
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