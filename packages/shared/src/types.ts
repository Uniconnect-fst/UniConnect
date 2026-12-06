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
  /** US24 : photo de profil. */
  avatarUrl?: string | null;
}

/** US24 : profil modifiable par l'étudiant. */
export interface ProfileDto {
  filiere: string | null;
  niveau: string | null;
  bio: string | null;
  avatarUrl: string | null;
}

export interface StudentSummary {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
}

/** US24 : étudiant tel que vu par les responsables de ses clubs. */
export interface StudentDetails extends StudentSummary {
  filiere: string | null;
  niveau: string | null;
  bio?: string | null;
  avatarUrl?: string | null;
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
  student: StudentDetails;
}

/** US09 : membre accepté d'un club (`id` = identifiant de l'adhésion). */
export interface ClubMemberDto {
  id: string;
  clubId: string;
  role: MembershipRole;
  /** Date d'acceptation (ou de création pour les responsables désignés à la création du club). */
  joinedAt: string;
  student: StudentDetails;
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

/** US05 + US12 + US27 : détail d'un événement, et la situation de l'utilisateur connecté. */
export interface EventDetailDto {
  event: AgendaEventDto;
  /** Toujours false pour un visiteur non connecté. */
  isRegistered: boolean;
  /** US27 : rang (1 = prochain promu) dans la liste d'attente ; null si l'utilisateur n'y est pas. */
  waitlistPosition: number | null;
}

/** US28 : un mois de l'évolution des membres du club. */
export interface MemberGrowthPoint {
  /** Mois au format « 2026-11 », à l'heure du campus. */
  month: string;
  /** Membres acceptés ce mois-là. */
  newMembers: number;
  /** Total de membres à la fin de ce mois. */
  totalMembers: number;
}

/** US28 : taux de remplissage d'un événement. */
export interface EventFillDto {
  id: string;
  title: string;
  startsAt: string;
  capacity: number;
  registeredCount: number;
  /** Pourcentage entier, 0 à 100. */
  fillRate: number;
}

/** US28 : statistiques d'un club, pour ses responsables. */
export interface ClubStatsDto {
  memberCount: number;
  pendingRequests: number;
  postCount: number;
  upcomingEventCount: number;
  /** Événements non annulés déjà passés ou à venir. */
  eventCount: number;
  /** Inscriptions sur l'ensemble des événements non annulés. */
  totalRegistrations: number;
  /** Taux de remplissage moyen des événements non annulés, en pourcentage ; null s'il n'y en a pas. */
  averageFillRate: number | null;
  /** Les six derniers mois, du plus ancien au plus récent. */
  memberGrowth: MemberGrowthPoint[];
  /** Événements non annulés, les plus récents d'abord (dix au plus). */
  events: EventFillDto[];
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

export interface PersonDto {
  id: string;
  firstName: string;
  lastName: string;
}

/** US03 : club tel qu'affiché dans l'annuaire. */
export interface ClubCardDto extends ClubDto {
  /** Statut de la demande ou de l'adhésion de l'utilisateur connecté dans ce club ; absent pour un visiteur. */
  membershipStatus?: MembershipStatus | null;
  logoUrl: string | null;
  /** Membres acceptés, responsables compris. */
  memberCount: number;
}

/** US04 : club tel qu'affiché sur sa page. */
export interface ClubDetailDto extends ClubCardDto {
  bannerUrl: string | null;
}

/** US07 + US13 : adhésion ou demande d'adhésion de l'étudiant connecté. */
export interface MyMembershipDto {
  id: string;
  clubId: string;
  status: MembershipStatus;
  role: MembershipRole;
  message: string | null;
  createdAt: string;
  decidedAt: string | null;
  club: { id: string; slug: string; name: string; category: ClubCategory; isActive: boolean };
}

/** US04 : page d'un club, telle que l'utilisateur (connecté ou non) a le droit de la voir. */
export interface ClubPageDto {
  club: ClubDetailDto;
  responsables: PersonDto[];
  /** De la plus récente à la plus ancienne. */
  posts: PostDto[];
  /** Événements non terminés, du plus proche au plus lointain. */
  events: EventDto[];
  /** Adhésion de l'utilisateur connecté dans ce club ; null s'il n'en a pas (ou visiteur). */
  membership: MyMembershipDto | null;
}

/** US07 : issue d'un retrait (demande annulée ou club quitté). */
export interface MembershipWithdrawalDto {
  result: 'cancelled' | 'left';
}

/** US13 : espace personnel de l'étudiant. */
export interface MySpaceDto {
  /** Clubs dont l'étudiant est membre. */
  clubs: MyMembershipDto[];
  /** Demandes en attente ou refusées, de la plus récente à la plus ancienne. */
  requests: MyMembershipDto[];
  /** Événements à venir auxquels l'étudiant est inscrit. */
  events: AgendaEventDto[];
}

/** US06 : page d'accueil. */
export interface HomeDto {
  /** Clubs actifs ayant le plus de membres. */
  featuredClubs: ClubCardDto[];
  /** Prochains événements publics. */
  upcomingEvents: AgendaEventDto[];
}

/** US19 : compte tel que l'administration le voit dans la liste des comptes. */
export interface AdminUserDto {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  status: UserStatus;
  createdAt: string;
}

/** US23 : chiffres clés de la plateforme. */
export interface AdminStatsDto {
  users: number;
  activeClubs: number;
  upcomingEvents: number;
  openReports: number;
}

/** US25 : nature d'une notification. */
export type NotificationKind = 'membership_accepted' | 'membership_refused' | 'responsable_designated' | 'event_published';

/** US25 : notification de l'étudiant connecté (calculée à partir de ses adhésions et des événements de ses clubs). */
export interface NotificationDto {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  createdAt: string;
  /** Adresse de l'application vers l'élément concerné. */
  link: string;
}

/** Corps d'erreur uniforme de l'API. */
export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}