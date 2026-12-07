export const USER_ROLES = ['etudiant', 'enseignant', 'administrateur'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const USER_STATUSES = ['actif', 'suspendu'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

/** US24 : niveaux d'études (licence, master, cycle ingénieur, doctorat). */
export const STUDY_LEVELS = ['L1', 'L2', 'L3', 'M1', 'M2', 'ING1', 'ING2', 'ING3', 'Doctorat'] as const;
export type StudyLevel = (typeof STUDY_LEVELS)[number];

export const MEMBERSHIP_STATUSES = ['en_attente', 'accepte', 'refuse'] as const;
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

/** Role d'un membre DANS un club (le role de compte reste UserRole). */
export const MEMBERSHIP_ROLES = ['membre', 'responsable'] as const;
export type MembershipRole = (typeof MEMBERSHIP_ROLES)[number];

export const EVENT_STATUSES = ['planifie', 'annule'] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const VISIBILITIES = ['public', 'membres'] as const;
export type Visibility = (typeof VISIBILITIES)[number];

/** US21 : contenus signalables et motifs de signalement. */
export const REPORT_TARGET_TYPES = ['post', 'event', 'club'] as const;
export type ReportTargetType = (typeof REPORT_TARGET_TYPES)[number];

export const REPORT_REASONS = ['spam', 'contenu_inapproprie', 'harcelement', 'fausse_information', 'autre'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** US22 : traitement d'un signalement par un administrateur. */
export const REPORT_STATUSES = ['ouvert', 'traite', 'rejete'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const CLUB_CATEGORIES = ['sport', 'tech', 'arts', 'culture', 'social', 'science', 'autre'] as const;
export type ClubCategory = (typeof CLUB_CATEGORIES)[number];

/** Fuseau d'affichage : les dates sont stockees en UTC. */
export const CAMPUS_TIMEZONE = 'Africa/Tunis';