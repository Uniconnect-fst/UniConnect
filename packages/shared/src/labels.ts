import type { ClubCategory, MembershipRole, ReportReason, ReportTargetType, UserRole, Visibility } from './enums.js';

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

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  spam: 'Spam',
  contenu_inapproprie: 'Contenu inapproprié',
  harcelement: 'Harcèlement',
  fausse_information: 'Fausse information',
  autre: 'Autre',
};

/** « Signaler cette annonce / cet événement / ce club ». */
export const REPORT_TARGET_LABELS: Record<ReportTargetType, string> = {
  post: 'cette annonce',
  event: 'cet événement',
  club: 'ce club',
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