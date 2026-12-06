import type {
  ClubCategory,
  UserStatus,
  MembershipRole,
  MembershipStatus,
  ReportReason,
  ReportStatus,
  ReportTargetType,
  UserRole,
  Visibility,
} from './enums.js';
import type { ReportDecision } from './schemas.js';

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

/** US22 : nature du contenu signalé (file de l'administration). */
export const REPORT_TARGET_TYPE_LABELS: Record<ReportTargetType, string> = {
  post: 'Annonce',
  event: 'Événement',
  club: 'Club',
};

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  ouvert: 'Ouvert',
  traite: 'Traité',
  rejete: 'Rejeté',
};

export const REPORT_DECISION_LABELS: Record<ReportDecision, string> = {
  masquer: 'Masquer le contenu',
  ignorer: 'Ignorer',
  suspendre: 'Suspendre l’auteur',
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

/** US13 : statut d'une demande d'adhésion. */
export const MEMBERSHIP_STATUS_LABELS: Record<MembershipStatus, string> = {
  en_attente: 'En attente',
  accepte: 'Acceptée',
  refuse: 'Refusée',
};

/** US19 : statut d'un compte. */
export const USER_STATUS_LABELS: Record<UserStatus, string> = {
  actif: 'Actif',
  suspendu: 'Suspendu',
};
