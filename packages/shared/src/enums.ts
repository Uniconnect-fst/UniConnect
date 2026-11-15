export const USER_ROLES = ['etudiant', 'enseignant', 'administrateur'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const USER_STATUSES = ['actif', 'suspendu'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const MEMBERSHIP_STATUSES = ['en_attente', 'accepte', 'refuse'] as const;
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

/** Role d'un membre DANS un club (le role de compte reste UserRole). */
export const MEMBERSHIP_ROLES = ['membre', 'responsable'] as const;
export type MembershipRole = (typeof MEMBERSHIP_ROLES)[number];

export const EVENT_STATUSES = ['planifie', 'annule'] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const VISIBILITIES = ['public', 'membres'] as const;
export type Visibility = (typeof VISIBILITIES)[number];

export const CLUB_CATEGORIES = ['sport', 'tech', 'arts', 'culture', 'social', 'science', 'autre'] as const;
export type ClubCategory = (typeof CLUB_CATEGORIES)[number];

/** Fuseau d'affichage : les dates sont stockees en UTC. */
export const CAMPUS_TIMEZONE = 'Africa/Tunis';