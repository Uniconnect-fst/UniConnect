import { z } from 'zod';
import { CLUB_CATEGORIES, USER_ROLES, USER_STATUSES, REPORT_REASONS, REPORT_TARGET_TYPES, STUDY_LEVELS, VISIBILITIES } from './enums.js';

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

/** US03 : recherche dans l'annuaire des clubs (nom + catégorie). */
export const clubDirectoryQuerySchema = z.object({
  q: z.string().trim().max(100).default(''),
  category: z.enum(CLUB_CATEGORIES).optional(),
});
export type ClubDirectoryQuery = z.infer<typeof clubDirectoryQuerySchema>;

/** US07 : demande d'adhésion, avec un message facultatif. */
export const membershipRequestSchema = z.object({
  message: z
    .string()
    .trim()
    .max(500, 'Message trop long')
    .optional()
    .transform((value) => (value ? value : null)),
});
export type MembershipRequestInput = z.infer<typeof membershipRequestSchema>;

/** US03 : texte comparable sans tenir compte des accents ni de la casse (« Théâtre » = « theatre »). */
export function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** US08 : décision du responsable sur une demande d'adhésion. */
export const MEMBERSHIP_DECISIONS = ['accepte', 'refuse'] as const;
export const decideMembershipSchema = z.object({
  decision: z.enum(MEMBERSHIP_DECISIONS),
});
export type DecideMembershipInput = z.infer<typeof decideMembershipSchema>;

/** US10 : annonce d'un club (titre, contenu, image facultative donnée par son adresse). */
export const postInputSchema = z.object({
  title: z.string().trim().min(3, 'Titre trop court').max(120, 'Titre trop long'),
  content: z.string().trim().min(1, 'Contenu obligatoire').max(5000, 'Contenu trop long'),
  imageUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => v === '' || /^https?:\/\/\S+$/i.test(v), "Adresse d'image invalide (http:// ou https://)")
    .transform((v) => (v === '' ? null : v))
    .nullish()
    .transform((v) => v ?? null),
  /** US16 : « membres » = réservée aux membres du club. */
  visibility: z.enum(VISIBILITIES).default('public'),
});
export type PostInput = z.infer<typeof postInputSchema>;

/** Date et heure au format ISO 8601 avec fuseau (ex. « 2026-12-01T17:00:00Z »), stockée en UTC. */
const isoDateTime = (message: string) => z.string().datetime({ offset: true, message });

/**
 * US11 : événement d'un club (création et modification).
 * Règles : fin après le début, date limite d'inscription au plus tard au début, capacité ≥ 1.
 */
export const eventInputSchema = z
  .object({
    title: z.string().trim().min(3, 'Titre trop court').max(120, 'Titre trop long'),
    description: z.string().trim().max(5000, 'Description trop longue').default(''),
    location: z.string().trim().min(2, 'Lieu obligatoire').max(200, 'Lieu trop long'),
    startsAt: isoDateTime('Date de début invalide'),
    endsAt: isoDateTime('Date de fin invalide'),
    registrationDeadline: isoDateTime("Date limite d'inscription invalide"),
    capacity: z
      .number({ message: 'Capacité invalide' })
      .int('La capacité doit être un nombre entier')
      .min(1, 'La capacité doit être au moins 1')
      .max(100000, 'Capacité trop grande'),
    /** US16 : « membres » = réservé aux membres du club. */
    visibility: z.enum(VISIBILITIES).default('public'),
  })
  .refine((e) => Date.parse(e.endsAt) > Date.parse(e.startsAt), {
    message: 'La fin doit être après le début',
    path: ['endsAt'],
  })
  .refine((e) => Date.parse(e.registrationDeadline) <= Date.parse(e.startsAt), {
    message: "La date limite d'inscription doit précéder le début",
    path: ['registrationDeadline'],
  });
export type EventInput = z.infer<typeof eventInputSchema>;

/** US05 : agenda des événements à venir, paginé (`?page=2`) ; US29 : filtres combinables. */
export const AGENDA_PAGE_SIZE = 10;
export const agendaQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  /** Adresse (slug) du club organisateur. */
  club: z.string().regex(/^[a-z0-9-]{1,80}$/, 'Club invalide').optional(),
  category: z.enum(CLUB_CATEGORIES).optional(),
  /** Période, jours inclus, à l'heure du campus (« 2026-12-09 »). */
  from: z.string().date('Date invalide').optional(),
  to: z.string().date('Date invalide').optional(),
});
export type AgendaQuery = z.infer<typeof agendaQuerySchema>;

/** US29 : instant ISO où commence un jour du campus (Tunis : UTC+1 toute l'année), décalé de `plusDays` jours. */
export const campusDayStart = (day: string, plusDays = 0): string =>
  new Date(Date.parse(`${day}T00:00:00+01:00`) + plusDays * 86_400_000).toISOString();

/** US21 : signalement d'un contenu (motif + commentaire, obligatoire pour « autre »). */
export const reportInputSchema = z
  .object({
    targetType: z.enum(REPORT_TARGET_TYPES),
    targetId: z.string().uuid('Contenu invalide'),
    reason: z.enum(REPORT_REASONS, { message: 'Choisissez un motif' }),
    comment: z
      .string()
      .trim()
      .max(1000, 'Commentaire trop long (1000 caractères maximum)')
      .nullish()
      .transform((v) => (v ? v : null)),
  })
  .refine((r) => r.reason !== 'autre' || r.comment !== null, {
    message: 'Précisez le motif dans le commentaire',
    path: ['comment'],
  });
export type ReportInput = z.infer<typeof reportInputSchema>;

/**
 * US22 : décision de l'administration sur un signalement.
 * « masquer » cache le contenu, « ignorer » rejette le signalement,
 * « suspendre » suspend l'auteur et cache aussi le contenu.
 */
export const REPORT_DECISIONS = ['masquer', 'ignorer', 'suspendre'] as const;
export type ReportDecision = (typeof REPORT_DECISIONS)[number];
export const decideReportSchema = z.object({
  decision: z.enum(REPORT_DECISIONS, { message: 'Décision invalide' }),
});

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

/** US19 : recherche dans la liste des comptes (nom ou e-mail). */
export const adminUserQuerySchema = z.object({
  q: z.string().trim().max(100).default(''),
});

/** US19 : changement de rôle et/ou suspension ou réactivation d'un compte. */
export const updateUserSchema = z
  .object({
    role: z.enum(USER_ROLES).optional(),
    status: z.enum(USER_STATUSES).optional(),
  })
  .refine((v) => v.role !== undefined || v.status !== undefined, { message: 'Rien à modifier' });
export type UpdateUserInput = z.infer<typeof updateUserSchema>;

/** Champ vide = « non renseigné ». */
const emptyToNull = (value: unknown) => (typeof value === 'string' && value.trim() === '' ? null : value);

/** US24 : profil de l'étudiant ; tous les champs sont envoyés, null (ou vide) pour un champ non renseigné. */
export const profileInputSchema = z.object({
  filiere: z.preprocess(
    emptyToNull,
    z.string().trim().min(2, 'Filière trop courte').max(80, 'Filière trop longue (80 caractères maximum)').nullable(),
  ),
  niveau: z.preprocess(emptyToNull, z.enum(STUDY_LEVELS, { message: 'Niveau invalide' }).nullable()),
  bio: z.preprocess(emptyToNull, z.string().trim().max(500, 'Bio trop longue (500 caractères maximum)').nullable()),
  /** Photo hébergée par Clerk : aucune autre adresse n'est acceptée. */
  avatarUrl: z.preprocess(
    emptyToNull,
    z.string().max(1000).regex(/^https:\/\/img\.clerk\.com\/\S+$/, 'Photo invalide').nullable(),
  ),
});
export type ProfileInput = z.infer<typeof profileInputSchema>;

/** US15 : profil du club modifié par ses responsables (les images sont envoyées à part). */
export const clubProfileSchema = z.object({
  description: z.string().trim().max(2000, 'Description trop longue (2000 caractères maximum)'),
  category: z.enum(CLUB_CATEGORIES, { message: 'Catégorie invalide' }),
});
export type ClubProfileInput = z.infer<typeof clubProfileSchema>;

/** US15 : images du club et limites de téléversement. */
export const CLUB_IMAGE_KINDS = ['logo', 'banner'] as const;
export const clubImageKindSchema = z.enum(CLUB_IMAGE_KINDS, { message: 'Image invalide' });
export type ClubImageKind = (typeof CLUB_IMAGE_KINDS)[number];
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type ImageType = (typeof IMAGE_TYPES)[number];
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;

/** US18 : désactivation ou réactivation d'un club. */
export const clubStatusSchema = z.object({ isActive: z.boolean() });
export type ClubStatusInput = z.infer<typeof clubStatusSchema>;
