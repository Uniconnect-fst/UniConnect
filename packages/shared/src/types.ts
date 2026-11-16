import type {
  ClubCategory,
  EventStatus,
  MembershipRole,
  MembershipStatus,
  ReportReason,
  ReportStatus,
  ReportTargetType,
  UserRole,
  UserStatus,
  Visibility,
} from './enums.js';
import type { ReportDecision } from './schemas.js';

/** Utilisateur courant tel que renvoye par GET /api/me. */
export interface CurrentUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  status: UserStatus;
  /** Clubs dont l'utilisateur est responsable (membre accepte avec le role responsable). */
  managedClubIds: string[];
}

export interface StudentSummary {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
}

export interface ClubDto {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: ClubCategory;
  isOfficial: boolean;
  isActive: boolean;
}

/** US08 : demande d'adhésion telle que vue par le responsable du club. */
export interface MembershipRequestDto {
  id: string;
  clubId: string;
  status: MembershipStatus;
  /** Message facultatif laissé par l'étudiant. */
  message: string | null;
  createdAt: string;
  decidedAt: string | null;
  student: StudentSummary & { filiere: string | null; niveau: string | null };
}

/** US09 : membre accepté d'un club (`id` = identifiant de l'adhésion). */
export interface ClubMemberDto {
  id: string;
  clubId: string;
  role: MembershipRole;
  /** Date d'acceptation (ou de création pour les responsables désignés à la création du club). */
  joinedAt: string;
  student: StudentSummary & { filiere: string | null; niveau: string | null };
}

/** US10 : annonce publiée par les responsables d'un club. */
export interface PostDto {
  id: string;
  clubId: string;
  title: string;
  content: string;
  imageUrl: string | null;
  /** US16 : « public » ou « membres » (réservée aux membres du club). */
  visibility: Visibility;
  /** US22 : masquée par l'administration (seuls les administrateurs la voient encore). */
  isHidden: boolean;
  author: { id: string; firstName: string; lastName: string } | null;
  createdAt: string;
  updatedAt: string;
}

/** US11 : événement organisé par un club (dates en UTC, format ISO 8601). */
export interface EventDto {
  id: string;
  clubId: string;
  title: string;
  description: string;
  location: string;
  startsAt: string;
  endsAt: string;
  registrationDeadline: string;
  capacity: number;
  /** Nombre d'inscrits ; places restantes = capacity - registeredCount. */
  registeredCount: number;
  /** « annule » : l'événement reste visible avec ce statut. */
  status: EventStatus;
  /** US16 : « public » ou « membres » (réservé aux membres du club). */
  visibility: Visibility;
  /** US22 : masqué par l'administration (seuls les administrateurs le voient encore). */
  isHidden: boolean;
  createdAt: string;
  updatedAt: string;
}

/** US14 : inscription d'un étudiant à un événement. */
export interface EventRegistrationDto {
  id: string;
  registeredAt: string;
  student: StudentSummary;
}

/** US14 : inscrits d'un événement (nombre total = `event.registeredCount`, sur `event.capacity`). */
export interface EventRegistrationsDto {
  event: EventDto;
  /** Par ordre alphabétique (nom, prénom). */
  registrations: EventRegistrationDto[];
}

/** US05 : événement de l'agenda public, avec son club organisateur. */
export interface AgendaEventDto extends EventDto {
  club: { id: string; slug: string; name: string };
}

/** US05 + US12 : détail d'un événement, et si l'utilisateur connecté y est inscrit. */
export interface EventDetailDto {
  event: AgendaEventDto;
  /** Toujours false pour un visiteur non connecté. */
  isRegistered: boolean;
}

/** US05 : une page de l'agenda (événements à venir, du plus proche au plus lointain). */
export interface AgendaPageDto {
  events: AgendaEventDto[];
  page: number;
  pageSize: number;
  /** Nombre total d'événements à venir visibles par l'utilisateur. */
  total: number;
}

/** US21 : signalement déposé par un utilisateur. */
export interface ReportDto {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  comment: string | null;
  status: ReportStatus;
  createdAt: string;
}

/** US22 : contenu visé par un signalement, tel que l'administration le voit. */
export interface ReportTargetSummary {
  type: ReportTargetType;
  id: string;
  /** Titre de l'annonce ou de l'événement, nom du club ; null si le contenu a été supprimé depuis. */
  title: string | null;
  clubId: string | null;
  clubName: string | null;
  /** Auteur de l'annonce (null pour un événement, un club ou un contenu supprimé). */
  author: { id: string; firstName: string; lastName: string } | null;
  isHidden: boolean;
}

/** US22 : signalement dans la file de l'administration. */
export interface ReportQueueItemDto extends ReportDto {
  reporter: { id: string; firstName: string; lastName: string; email: string } | null;
  target: ReportTargetSummary;
}

/** US22 : résultat d'une décision (tous les signalements ouverts du même contenu sont clos). */
export interface ReportDecisionResultDto {
  decision: ReportDecision;
  status: ReportStatus;
  closedReportIds: string[];
}

/** Corps d'erreur uniforme de l'API. */
export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}