import type {
  AdminStatsDto,
  AdminUserDto,
  AgendaEventDto,
  ClubCardDto,
  ClubCategory,
  ClubDetailDto,
  ClubDto,
  ClubProfileInput,
  ImageType,
  ClubMemberDto,
  CurrentUser,
  DecideMembershipInput,
  EventDto,
  EventRegistrationDto,
  EventInput,
  MembershipRequestDto,
  MembershipRole,
  MyMembershipDto,
  PersonDto,
  PostDto,
  PostInput,
  ProfileDto,
  ProfileInput,
  ReportDto,
  ReportInput,
  ReportQueueItemDto,
  ReportStatus,
  ReportTargetType,
  StudentSummary,
  UserRole,
  UserStatus,
} from '@uniconnect/shared';
import type { Request } from 'express';

export type MembershipDecision = DecideMembershipInput['decision'];

/** Identite telle que connue de Clerk. */
export interface Identity {
  clerkId: string;
  email: string;
  emailVerified: boolean;
  firstName: string;
  lastName: string;
}

export interface IdentityProvider {
  /** Id Clerk de la session de la requete, ou null si non authentifiee. */
  getClerkId(req: Request): Promise<string | null>;
  fetchProfile(clerkId: string): Promise<Identity>;
  /** US19 : bloque ou débloque la connexion d'un compte côté fournisseur d'identité. */
  setBanned(clerkId: string, banned: boolean): Promise<void>;
}

export interface UserRepository {
  findByClerkId(clerkId: string): Promise<CurrentUser | null>;
  findById(id: string): Promise<CurrentUser | null>;
  create(identity: Identity, role: UserRole): Promise<CurrentUser>;
  searchStudents(query: string): Promise<StudentSummary[]>;
  /** US22 : suspension d'un compte. */
  setStatus(id: string, status: UserStatus): Promise<void>;
  /** US19 : comptes (nom ou e-mail contenant `query`), par ordre alphabétique. */
  list(query: string): Promise<AdminUserDto[]>;
  /** US19 : un compte tel que l'administration le voit, ou null. */
  findAdmin(id: string): Promise<AdminUserDto | null>;
  /** US19 : changement de rôle. */
  setRole(id: string, role: UserRole): Promise<void>;
  /** US19 : identifiant du compte chez le fournisseur d'identité, ou null. */
  clerkIdOf(id: string): Promise<string | null>;
  /** US24 : profil (photo, filière, niveau, bio), ou null. */
  findProfile(id: string): Promise<ProfileDto | null>;
  /** US24 : remplace le profil. */
  updateProfile(id: string, profile: ProfileInput): Promise<void>;
}

export interface NewClub {
  name: string;
  slug: string;
  description: string;
  category: string;
  isOfficial: boolean;
  createdBy: string;
  responsableId: string;
}

export interface ClubRepository {
  /** Cree le club et son responsable de facon atomique ; 'slug_taken' si l'URL existe deja. */
  createWithResponsable(club: NewClub): Promise<ClubDto | 'slug_taken'>;
  /** Clubs correspondant aux ids donnes, tries par nom. */
  findByIds(ids: readonly string[]): Promise<ClubDto[]>;
  /** US18 : désactive ou réactive un club ; null s'il n'existe pas. */
  setActive(id: string, isActive: boolean): Promise<ClubDto | null>;
  /** US15 : modifie les champs donnés du profil. */
  updateProfile(id: string, patch: ClubProfilePatch): Promise<void>;
}

export type ClubProfilePatch = Partial<ClubProfileInput & { logoUrl: string | null; bannerUrl: string | null }>;

/** US15 : stockage public des images. */
export interface ImageRepository {
  /** Enregistre l'image et renvoie son adresse publique. */
  upload(path: string, data: Buffer, type: ImageType): Promise<string>;
  /** Supprime une image envoyée par `upload` ; sans effet pour une autre adresse. */
  remove(url: string): Promise<void>;
}

export interface MembershipRepository {
  /** US08 : demandes en attente d'un club, de la plus ancienne a la plus recente. */
  listPending(clubId: string): Promise<MembershipRequestDto[]>;
  /**
   * US08 : enregistre la decision (auteur + date) si la demande est encore en attente.
   * 'not_found' si la demande n'existe pas dans ce club, 'already_decided' sinon.
   */
  decide(
    clubId: string,
    requestId: string,
    decision: MembershipDecision,
    decidedBy: string,
  ): Promise<MembershipRequestDto | 'not_found' | 'already_decided'>;
}

export interface MemberRepository {
  /** US09 : membres acceptés d'un club, responsables d'abord puis par nom. */
  listByClub(clubId: string): Promise<ClubMemberDto[]>;
  /** Membre accepté de ce club, ou null. */
  find(clubId: string, memberId: string): Promise<ClubMemberDto | null>;
  setRole(clubId: string, memberId: string, role: MembershipRole): Promise<ClubMemberDto | null>;
  /** false si le membre n'existe pas (ou plus) dans ce club. */
  remove(clubId: string, memberId: string): Promise<boolean>;
  countResponsables(clubId: string): Promise<number>;
  /** US16 : l'utilisateur est-il membre accepté (membre ou responsable) de ce club ? */
  isMember(clubId: string, userId: string): Promise<boolean>;
  /** US05 : clubs dont l'utilisateur est membre accepté (membre ou responsable). */
  clubIdsOf(userId: string): Promise<string[]>;
}

export interface PostRepository {
  /**
   * US10 : annonces d'un club, de la plus récente à la plus ancienne.
   * US22 : les annonces masquées ne sont incluses que si `includeHidden` (administrateurs).
   */
  listByClub(clubId: string, options?: { includeHidden?: boolean }): Promise<PostDto[]>;
  create(clubId: string, authorId: string, input: PostInput): Promise<PostDto>;
  /** 'not_found' si l'annonce n'existe pas dans ce club (ou est masquée, sauf `includeHidden`). */
  update(
    clubId: string,
    postId: string,
    input: PostInput,
    options?: { includeHidden?: boolean },
  ): Promise<PostDto | 'not_found'>;
  /** false si l'annonce n'existe pas dans ce club (ou est masquée, sauf `includeHidden`). */
  delete(clubId: string, postId: string, options?: { includeHidden?: boolean }): Promise<boolean>;
}

export interface EventRepository {
  /**
   * US11 : événements d'un club (annulés compris), du plus proche au plus lointain.
   * US22 : les événements masqués ne sont inclus que si `includeHidden` (administrateurs).
   */
  listByClub(clubId: string, options?: { includeHidden?: boolean }): Promise<EventDto[]>;
  /** Événement de ce club, ou null (aussi s'il est masqué, sauf `includeHidden`). */
  find(clubId: string, eventId: string, options?: { includeHidden?: boolean }): Promise<EventDto | null>;
  create(clubId: string, input: EventInput): Promise<EventDto>;
  /** 'not_found' si l'événement n'existe pas dans ce club. */
  update(clubId: string, eventId: string, input: EventInput): Promise<EventDto | 'not_found'>;
  /** Passe l'événement au statut « annule » ; 'not_found' s'il n'existe pas dans ce club. */
  cancel(clubId: string, eventId: string): Promise<EventDto | 'not_found'>;
  /** US25 : événements publiés (créés) depuis `since` dans ces clubs, à venir, non annulés ni masqués. */
  listRecentForClubs(clubIds: readonly string[], since: string): Promise<EventDto[]>;
  /** US05 : une page des événements qui commencent après `after`, du plus proche au plus lointain. */
  listUpcoming(query: UpcomingEventsQuery): Promise<{ events: AgendaEventDto[]; total: number }>;
  /**
   * US05 : un événement avec son club organisateur, ou null.
   * Masqué ou club désactivé : null, sauf `includeHidden` (administrateurs).
   */
  findWithClub(eventId: string, options?: { includeHidden?: boolean }): Promise<AgendaEventDto | null>;
  /** US13 : plusieurs événements avec leur club en une seule requête ; les masqués et ceux d'un club désactivé sont omis. */
  findManyWithClub(eventIds: string[]): Promise<AgendaEventDto[]>;
  /**
   * US12 : inscription atomique (vérifications et insertion dans la même transaction,
   * pour ne jamais dépasser la capacité, même avec des inscriptions simultanées).
   */
  register(eventId: string, userId: string): Promise<RegistrationResult>;
  /**
   * US12 : désinscription ; false si l'utilisateur n'était pas inscrit.
   * US27 : le premier de la liste d'attente prend la place libérée, dans la même transaction.
   */
  unregister(eventId: string, userId: string): Promise<boolean>;
  isRegistered(eventId: string, userId: string): Promise<boolean>;
  /** US27 : entrée dans la liste d'attente, seulement si l'événement est complet. */
  joinWaitlist(eventId: string, userId: string): Promise<WaitlistResult>;
  /** US27 : sortie de la liste d'attente ; false si l'utilisateur n'y était pas. */
  leaveWaitlist(eventId: string, userId: string): Promise<boolean>;
  /** US27 : rang dans la liste d'attente (1 = prochain promu), ou null. */
  waitlistPosition(eventId: string, userId: string): Promise<number | null>;
  /** US27 : remplit les places libres avec les premiers de la liste (après une hausse de capacité). */
  promoteWaitlist(eventId: string): Promise<void>;
}

/** US12 : issue d'une tentative d'inscription. */
export type RegistrationResult = 'ok' | 'not_found' | 'cancelled' | 'closed' | 'full' | 'duplicate';

/** US27 : issue d'une tentative d'entrée dans la liste d'attente. */
export type WaitlistResult =
  | 'ok'
  | 'not_found'
  | 'cancelled'
  | 'closed'
  | 'not_full'
  | 'registered'
  | 'duplicate';

export interface UpcomingEventsQuery {
  /** Instant ISO : seuls les événements qui commencent après sont renvoyés. */
  after: string;
  page: number;
  pageSize: number;
  /** US22 : inclure les événements masqués et ceux des clubs désactivés (administrateurs). */
  includeHidden: boolean;
  /** US16 : clubs dont les événements « membres » sont visibles ; 'all' pour un administrateur. */
  memberClubIds: readonly string[] | 'all';
  /** US29 : filtres facultatifs ; l'événement commence dans [from, before[ (instants ISO). */
  clubSlug?: string;
  category?: ClubCategory;
  from?: string;
  before?: string;
}

export interface RegistrationRepository {
  /** US14 : inscrits de l'événement, par ordre alphabétique (nom, prénom). */
  listByEvent(eventId: string): Promise<EventRegistrationDto[]>;
}

export interface ReportRepository {
  /** US21 : l'annonce, l'événement ou le club signalé existe-t-il ? */
  targetExists(type: ReportTargetType, id: string): Promise<boolean>;
  /** 'duplicate' si cet utilisateur a déjà signalé ce contenu. */
  create(reporterId: string, input: ReportInput): Promise<ReportDto | 'duplicate'>;
  /** US22 : signalements ouverts, du plus ancien au plus récent. */
  listOpen(): Promise<ReportQueueItemDto[]>;
  /** US22 : un signalement (quel que soit son statut), ou null. */
  find(id: string): Promise<ReportQueueItemDto | null>;
  /** US22 : masque l'annonce ou l'événement, désactive le club. */
  hideTarget(type: ReportTargetType, id: string): Promise<void>;
  /** US22 : clôt tous les signalements ouverts de ce contenu (auteur + date) ; renvoie leurs ids. */
  closeOpenFor(type: ReportTargetType, id: string, status: ReportStatus, handledBy: string): Promise<string[]>;
}

/** US03, US04, US07, US13 : annuaire des clubs et adhésions vues par l'étudiant. */
export interface DirectoryRepository {
  /** Clubs triés par nom, avec leur nombre de membres ; les clubs désactivés seulement si `includeInactive`. */
  listClubs(options: { includeInactive: boolean }): Promise<ClubCardDto[]>;
  findClubBySlug(slug: string): Promise<ClubDetailDto | null>;
  findClubById(id: string): Promise<ClubDetailDto | null>;
  /** Responsables du club, par ordre alphabétique. */
  listResponsables(clubId: string): Promise<PersonDto[]>;
  /** Adhésion (quel que soit son statut) de cet utilisateur dans ce club, ou null. */
  findMembership(clubId: string, userId: string): Promise<MyMembershipDto | null>;
  /** US07 : 'duplicate' si une adhésion existe déjà pour ce club (une seule demande par club). */
  createRequest(clubId: string, userId: string, message: string | null): Promise<MyMembershipDto | 'duplicate'>;
  /** US07 : une demande refusée redevient « en attente » ; null si elle n'est plus refusée. */
  reopenRequest(membershipId: string, message: string | null): Promise<MyMembershipDto | null>;
  deleteMembership(membershipId: string): Promise<void>;
  /** US13 : toutes les adhésions de l'utilisateur, de la plus récente à la plus ancienne. */
  listMembershipsOf(userId: string): Promise<MyMembershipDto[]>;
  /** US13 : événements auxquels l'utilisateur est inscrit. */
  registeredEventIds(userId: string): Promise<string[]>;
}

/** US23 : chiffres clés de la plateforme. */
export interface StatsRepository {
  counts(): Promise<AdminStatsDto>;
}

/** Dépendances externes injectées dans l'application (réelles en production, factices en test). */
/** US25 : un e-mail à envoyer. */
export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** US25 : envoi d'e-mails ; `send` ne fait qu'enregistrer l'envoi (il part en arrière-plan). */
export interface Mailer {
  send(message: MailMessage): Promise<void>;
}

export interface Deps {
  identity: IdentityProvider;
  users: UserRepository;
  clubs: ClubRepository;
  memberships: MembershipRepository;
  members: MemberRepository;
  posts: PostRepository;
  events: EventRepository;
  registrations: RegistrationRepository;
  reports: ReportRepository;
  directory: DirectoryRepository;
  stats: StatsRepository;
  images: ImageRepository;
  /** E-mails promus administrateur a leur premiere connexion (amorcage). */
  adminEmails: ReadonlySet<string>;
  /** US25 : envoi des notifications par e-mail. */
  mailer: Mailer;
  /** US25 : adresse du site, pour les liens des e-mails. */
  appUrl: string;
}