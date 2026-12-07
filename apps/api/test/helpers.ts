import type {
  AdminUserDto,
  AgendaEventDto,
  ClubCardDto,
  ClubDetailDto,
  ClubDto,
  ClubMemberDto,
  CurrentUser,
  EventDto,
  EventInput,
  EventRegistrationDto,
  MembershipRequestDto,
  MembershipRole,
  MembershipStatus,
  MyMembershipDto,
  PostDto,
  PostInput,
  ProfileDto,
  ProfileInput,
  ReportDto,
  ReportInput,
  ReportQueueItemDto,
  ReportStatus,
  ReportTargetSummary,
  ReportTargetType,
  StudentSummary,
  UserRole,
  UserStatus,
} from '@uniconnect/shared';
import { createApp } from '../src/app.js';
import { compareMembers } from '../src/repositories/member.repository.js';
import { compareRegistrations } from '../src/repositories/registration.repository.js';
import type {
  ClubProfilePatch,
  ClubRepository,
  Deps,
  MailMessage,
  DirectoryRepository,
  EventRepository,
  Identity,
  MemberRepository,
  RegistrationRepository,
  MembershipDecision,
  MembershipRepository,
  NewClub,
  PostRepository,
  RegistrationResult,
  ReportRepository,
  StatsRepository,
  UpcomingEventsQuery,
  UserRepository,
  WaitlistResult,
} from '../src/types/domain.js';

/** Ligne de la table memberships : demandes (US08), membres (US09) et responsables. */
export interface StoredMembership {
  id: string;
  clubId: string;
  userId: string;
  status: MembershipStatus;
  role: MembershipRole;
  message: string | null;
  createdAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
}

/** Table memberships partagée par les faux dépôts, comme en base. */
export class MembershipStore {
  rows: StoredMembership[] = [];
  /** Branché sur FakeClubs par `setup()` : un club désactivé n'est plus géré (US22). */
  isClubActive: (clubId: string) => boolean = () => true;

  add(row: Omit<StoredMembership, 'id'>): StoredMembership {
    const stored = { id: crypto.randomUUID(), ...row };
    this.rows.push(stored);
    return stored;
  }

  managedClubIds(userId: string): string[] {
    return this.rows
      .filter((r) => r.userId === userId && r.status === 'accepte' && r.role === 'responsable')
      .map((r) => r.clubId)
      .filter((clubId) => this.isClubActive(clubId));
  }
}

type StoredUser = CurrentUser & { clerkId: string; filiere: string | null; niveau: string | null; bio: string | null; createdAt: string };

export class FakeUsers implements UserRepository {
  users: StoredUser[] = [];
  constructor(private readonly store: MembershipStore) {}

  async findByClerkId(clerkId: string) {
    return this.users.find((u) => u.clerkId === clerkId) ?? null;
  }
  async findById(id: string) {
    return this.users.find((u) => u.id === id) ?? null;
  }
  async create(identity: Identity, role: UserRole) {
    const store = this.store;
    const user: StoredUser = {
      id: crypto.randomUUID(),
      clerkId: identity.clerkId,
      email: identity.email,
      firstName: identity.firstName,
      lastName: identity.lastName,
      role,
      status: 'actif' as const,
      filiere: null,
      niveau: null,
      bio: null,
      avatarUrl: null,
      createdAt: new Date().toISOString(),
      // Comme en base : calculé à partir des adhésions « responsable » acceptées.
      get managedClubIds() {
        return store.managedClubIds(this.id);
      },
    };
    this.users.push(user);
    return user;
  }
  async searchStudents(q: string): Promise<StudentSummary[]> {
    return this.users
      .filter((u) => u.role === 'etudiant' && u.status === 'actif')
      .filter((u) => `${u.firstName} ${u.lastName} ${u.email}`.toLowerCase().includes(q.toLowerCase()))
      .map(({ id, email, firstName, lastName }) => ({ id, email, firstName, lastName }));
  }

  async setStatus(id: string, status: UserStatus) {
    this.users.find((u) => u.id === id)!.status = status;
  }

  private admin(u: StoredUser): AdminUserDto {
    return {
      id: u.id,
      email: u.email,
      firstName: u.firstName,
      lastName: u.lastName,
      role: u.role,
      status: u.status,
      createdAt: u.createdAt,
    };
  }
  async list(q: string): Promise<AdminUserDto[]> {
    const needle = q.toLowerCase();
    return this.users
      .filter((u) => `${u.firstName} ${u.lastName} ${u.email}`.toLowerCase().includes(needle))
      .map((u) => this.admin(u))
      .sort((a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName));
  }
  async findAdmin(id: string) {
    const u = this.users.find((x) => x.id === id);
    return u ? this.admin(u) : null;
  }
  async setRole(id: string, role: UserRole) {
    this.users.find((u) => u.id === id)!.role = role;
  }
  async clerkIdOf(id: string) {
    return this.users.find((u) => u.id === id)?.clerkId ?? null;
  }

  async findProfile(id: string): Promise<ProfileDto | null> {
    const u = this.users.find((x) => x.id === id);
    return u ? { filiere: u.filiere, niveau: u.niveau, bio: u.bio, avatarUrl: u.avatarUrl ?? null } : null;
  }
  async updateProfile(id: string, profile: ProfileInput) {
    Object.assign(this.users.find((u) => u.id === id)!, profile);
  }

  student(userId: string) {
    const u = this.users.find((x) => x.id === userId)!;
    const { id, email, firstName, lastName, filiere, niveau, bio, avatarUrl } = u;
    return { id, email, firstName, lastName, filiere, niveau, bio, avatarUrl };
  }
}

export class FakeClubs implements ClubRepository {
  clubs: ClubDto[] = [];
  constructor(private readonly store: MembershipStore) {}
  async createWithResponsable(club: NewClub): Promise<ClubDto | 'slug_taken'> {
    if (this.clubs.some((c) => c.slug === club.slug)) return 'slug_taken';
    const dto: ClubDto = {
      id: crypto.randomUUID(),
      slug: club.slug,
      name: club.name,
      description: club.description,
      category: club.category as ClubDto['category'],
      isOfficial: club.isOfficial,
      isActive: true,
    };
    this.clubs.push(dto);
    const now = new Date().toISOString();
    this.store.add({
      clubId: dto.id,
      userId: club.responsableId,
      status: 'accepte',
      role: 'responsable',
      message: null,
      createdAt: now,
      decidedAt: now,
      decidedBy: club.createdBy,
    });
    return dto;
  }
  async findByIds(ids: readonly string[]) {
    return this.clubs.filter((c) => ids.includes(c.id)).sort((a, b) => a.name.localeCompare(b.name));
  }
  async updateProfile(id: string, patch: ClubProfilePatch) {
    Object.assign(this.clubs.find((c) => c.id === id)!, patch);
  }
  async setActive(id: string, isActive: boolean) {
    const club = this.clubs.find((c) => c.id === id);
    if (!club) return null;
    club.isActive = isActive;
    return club;
  }
}

export class FakeMemberships implements MembershipRepository {
  constructor(
    private readonly store: MembershipStore,
    private readonly users: FakeUsers,
  ) {}

  get rows() {
    return this.store.rows;
  }

  /** Simule une demande deposee par un etudiant (US07, portee par une autre US). */
  addRequest(clubId: string, userId: string, message: string | null = null, createdAt = new Date().toISOString()) {
    return this.store.add({
      clubId,
      userId,
      status: 'en_attente',
      role: 'membre',
      message,
      createdAt,
      decidedAt: null,
      decidedBy: null,
    });
  }

  private dto(r: StoredMembership): MembershipRequestDto {
    return {
      id: r.id,
      clubId: r.clubId,
      status: r.status,
      message: r.message,
      createdAt: r.createdAt,
      decidedAt: r.decidedAt,
      student: this.users.student(r.userId),
    };
  }

  async listPending(clubId: string) {
    return this.store.rows
      .filter((r) => r.clubId === clubId && r.status === 'en_attente')
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((r) => this.dto(r));
  }

  async decide(clubId: string, requestId: string, decision: MembershipDecision, decidedBy: string) {
    const row = this.store.rows.find((r) => r.id === requestId && r.clubId === clubId);
    if (!row) return 'not_found' as const;
    if (row.status !== 'en_attente') return 'already_decided' as const;
    row.status = decision;
    row.decidedBy = decidedBy;
    row.decidedAt = new Date().toISOString();
    return this.dto(row);
  }
}

export class FakeMembers implements MemberRepository {
  constructor(
    private readonly store: MembershipStore,
    private readonly users: FakeUsers,
  ) {}

  /** Ajoute directement un membre accepté (raccourci de test). */
  addMember(clubId: string, userId: string, role: MembershipRole = 'membre') {
    const now = new Date().toISOString();
    return this.store.add({
      clubId,
      userId,
      status: 'accepte',
      role,
      message: null,
      createdAt: now,
      decidedAt: now,
      decidedBy: null,
    });
  }

  private row(clubId: string, memberId: string) {
    return this.store.rows.find((r) => r.id === memberId && r.clubId === clubId && r.status === 'accepte');
  }

  private dto(r: StoredMembership): ClubMemberDto {
    return {
      id: r.id,
      clubId: r.clubId,
      role: r.role,
      joinedAt: r.decidedAt ?? r.createdAt,
      student: this.users.student(r.userId),
    };
  }

  async listByClub(clubId: string) {
    return this.store.rows
      .filter((r) => r.clubId === clubId && r.status === 'accepte')
      .map((r) => this.dto(r))
      .sort(compareMembers);
  }
  async find(clubId: string, memberId: string) {
    const r = this.row(clubId, memberId);
    return r ? this.dto(r) : null;
  }
  async setRole(clubId: string, memberId: string, role: MembershipRole) {
    const r = this.row(clubId, memberId);
    if (!r) return null;
    r.role = role;
    return this.dto(r);
  }
  async remove(clubId: string, memberId: string) {
    const r = this.row(clubId, memberId);
    if (!r) return false;
    this.store.rows = this.store.rows.filter((x) => x !== r);
    return true;
  }
  async isMember(clubId: string, userId: string) {
    return this.store.rows.some((r) => r.clubId === clubId && r.userId === userId && r.status === 'accepte');
  }
  async clubIdsOf(userId: string) {
    return this.store.rows.filter((r) => r.userId === userId && r.status === 'accepte').map((r) => r.clubId);
  }
  async countResponsables(clubId: string) {
    return this.store.rows.filter((r) => r.clubId === clubId && r.status === 'accepte' && r.role === 'responsable')
      .length;
  }
}

export class FakePosts implements PostRepository {
  posts: PostDto[] = [];
  private clock = Date.parse('2026-11-01T08:00:00Z');
  constructor(private readonly users: FakeUsers) {}

  /** Horloge croissante : l'ordre « plus récente d'abord » reste déterministe. */
  private now() {
    this.clock += 60_000;
    return new Date(this.clock).toISOString();
  }

  async listByClub(clubId: string, { includeHidden = false } = {}) {
    return this.posts
      .filter((p) => p.clubId === clubId && (includeHidden || !p.isHidden))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async create(clubId: string, authorId: string, input: PostInput) {
    const u = this.users.users.find((x) => x.id === authorId)!;
    const at = this.now();
    const post: PostDto = {
      id: crypto.randomUUID(),
      clubId,
      ...input,
      isHidden: false,
      author: { id: u.id, firstName: u.firstName, lastName: u.lastName },
      createdAt: at,
      updatedAt: at,
    };
    this.posts.push(post);
    return post;
  }
  async update(clubId: string, postId: string, input: PostInput, { includeHidden = false } = {}) {
    const post = this.posts.find((p) => p.id === postId && p.clubId === clubId && (includeHidden || !p.isHidden));
    if (!post) return 'not_found' as const;
    Object.assign(post, input, { updatedAt: this.now() });
    return post;
  }
  async delete(clubId: string, postId: string, { includeHidden = false } = {}) {
    const before = this.posts.length;
    this.posts = this.posts.filter(
      (p) => !(p.id === postId && p.clubId === clubId && (includeHidden || !p.isHidden)),
    );
    return this.posts.length < before;
  }
}

export class FakeEvents implements EventRepository {
  events: EventDto[] = [];
  private clock = Date.now() - 3_600_000;
  constructor(private readonly clubs: FakeClubs) {}

  private now() {
    this.clock += 60_000;
    return new Date(this.clock).toISOString();
  }

  /** Simule des inscriptions (US12, portée par une autre branche). */
  setRegisteredCount(eventId: string, count: number) {
    this.events.find((e) => e.id === eventId)!.registeredCount = count;
  }

  /** Simule un événement masqué par l'administration (US22). */
  hide(eventId: string) {
    this.events.find((e) => e.id === eventId)!.isHidden = true;
  }

  private row(clubId: string, eventId: string) {
    return this.events.find((e) => e.id === eventId && e.clubId === clubId);
  }

  async listByClub(clubId: string, { includeHidden = false } = {}) {
    return this.events
      .filter((e) => e.clubId === clubId && (includeHidden || !e.isHidden))
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  }
  async find(clubId: string, eventId: string, { includeHidden = false } = {}) {
    const event = this.row(clubId, eventId);
    return event && (includeHidden || !event.isHidden) ? event : null;
  }
  async create(clubId: string, input: EventInput) {
    const at = this.now();
    const event: EventDto = {
      id: crypto.randomUUID(),
      clubId,
      ...input,
      registeredCount: 0,
      status: 'planifie',
      isHidden: false,
      createdAt: at,
      updatedAt: at,
    };
    this.events.push(event);
    return event;
  }
  async update(clubId: string, eventId: string, input: EventInput) {
    const event = this.row(clubId, eventId);
    if (!event) return 'not_found' as const;
    Object.assign(event, input, { updatedAt: this.now() });
    return event;
  }
  async cancel(clubId: string, eventId: string) {
    const event = this.row(clubId, eventId);
    if (!event) return 'not_found' as const;
    Object.assign(event, { status: 'annule', updatedAt: this.now() });
    return event;
  }

  private withClub(event: EventDto): AgendaEventDto {
    const club = this.clubs.clubs.find((c) => c.id === event.clubId)!;
    return { ...event, club: { id: club.id, slug: club.slug, name: club.name } };
  }
  private isShown(event: EventDto, includeHidden: boolean) {
    const club = this.clubs.clubs.find((c) => c.id === event.clubId);
    return !!club && (includeHidden || (!event.isHidden && club.isActive));
  }

  async listUpcoming(q: UpcomingEventsQuery) {
    const all = this.events
      .filter((e) => Date.parse(e.startsAt) > Date.parse(q.after) && this.isShown(e, q.includeHidden))
      .filter((e) => e.visibility === 'public' || q.memberClubIds === 'all' || q.memberClubIds.includes(e.clubId))
      .filter((e) => {
        const club = this.clubs.clubs.find((c) => c.id === e.clubId)!;
        const at = Date.parse(e.startsAt);
        return (
          (!q.clubSlug || club.slug === q.clubSlug) &&
          (!q.category || club.category === q.category) &&
          (!q.from || at >= Date.parse(q.from)) &&
          (!q.before || at < Date.parse(q.before))
        );
      })
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt) || a.id.localeCompare(b.id));
    const from = (q.page - 1) * q.pageSize;
    return { events: all.slice(from, from + q.pageSize).map((e) => this.withClub(e)), total: all.length };
  }
  async findWithClub(eventId: string, { includeHidden = false } = {}) {
    const event = this.events.find((e) => e.id === eventId);
    return event && this.isShown(event, includeHidden) ? this.withClub(event) : null;
  }

  /** Nombre d'appels à findManyWithClub, pour vérifier qu'une page ne fait pas une requête par événement. */
  findManyCalls = 0;
  async findManyWithClub(eventIds: string[]) {
    this.findManyCalls += 1;
    return this.events
      .filter((e) => eventIds.includes(e.id) && this.isShown(e, false))
      .map((e) => this.withClub(e));
  }

  async listRecentForClubs(clubIds: readonly string[], since: string) {
    return this.events
      .filter(
        (e) =>
          clubIds.includes(e.clubId) &&
          !e.isHidden &&
          e.status === 'planifie' &&
          e.createdAt >= since &&
          Date.parse(e.startsAt) > Date.now(),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  /** Inscrits par événement (table event_registrations). */
  registrations = new Map<string, Set<string>>();

  /** Mêmes vérifications, dans le même ordre, que la fonction SQL `register_for_event`. */
  async register(eventId: string, userId: string): Promise<RegistrationResult> {
    const event = this.events.find((e) => e.id === eventId);
    if (!event) return 'not_found';
    if (event.status === 'annule') return 'cancelled';
    if (Date.now() > Date.parse(event.registrationDeadline)) return 'closed';
    if (event.registeredCount >= event.capacity) return 'full';
    const registered = this.registrations.get(eventId) ?? new Set<string>();
    if (registered.has(userId)) return 'duplicate';
    registered.add(userId);
    this.registrations.set(eventId, registered);
    event.registeredCount += 1;
    this.waitlists.set(eventId, (this.waitlists.get(eventId) ?? []).filter((id) => id !== userId));
    return 'ok';
  }
  async unregister(eventId: string, userId: string) {
    if (!this.registrations.get(eventId)?.delete(userId)) return false;
    this.events.find((e) => e.id === eventId)!.registeredCount -= 1;
    this.fillFromWaitlist(eventId);
    return true;
  }
  async isRegistered(eventId: string, userId: string) {
    return this.registrations.get(eventId)?.has(userId) ?? false;
  }

  /** US27 : liste d'attente par événement, dans l'ordre d'arrivée (table event_waitlist). */
  waitlists = new Map<string, string[]>();

  /** Même logique que la fonction SQL `fill_event_from_waitlist`. */
  private fillFromWaitlist(eventId: string) {
    const event = this.events.find((e) => e.id === eventId);
    if (!event || event.status === 'annule') return;
    const queue = this.waitlists.get(eventId) ?? [];
    const registered = this.registrations.get(eventId) ?? new Set<string>();
    while (event.registeredCount < event.capacity && queue.length > 0) {
      registered.add(queue.shift()!);
      event.registeredCount += 1;
    }
    this.registrations.set(eventId, registered);
  }

  /** Mêmes vérifications, dans le même ordre, que la fonction SQL `join_event_waitlist`. */
  async joinWaitlist(eventId: string, userId: string): Promise<WaitlistResult> {
    const event = this.events.find((e) => e.id === eventId);
    if (!event) return 'not_found';
    if (event.status === 'annule') return 'cancelled';
    if (Date.now() > Date.parse(event.registrationDeadline)) return 'closed';
    if (this.registrations.get(eventId)?.has(userId)) return 'registered';
    if (event.registeredCount < event.capacity) return 'not_full';
    const queue = this.waitlists.get(eventId) ?? [];
    if (queue.includes(userId)) return 'duplicate';
    this.waitlists.set(eventId, [...queue, userId]);
    return 'ok';
  }
  async leaveWaitlist(eventId: string, userId: string) {
    const queue = this.waitlists.get(eventId) ?? [];
    if (!queue.includes(userId)) return false;
    this.waitlists.set(eventId, queue.filter((id) => id !== userId));
    return true;
  }
  async waitlistPosition(eventId: string, userId: string) {
    const index = (this.waitlists.get(eventId) ?? []).indexOf(userId);
    return index === -1 ? null : index + 1;
  }
  async promoteWaitlist(eventId: string) {
    this.fillFromWaitlist(eventId);
  }
}

type StoredReport =ReportDto & { reporterId: string; handledBy: string | null; handledAt: string | null };

export class FakeReports implements ReportRepository {
  reports: StoredReport[] = [];
  /** Événements existants (le module événements arrive avec US11). */
  events = new Map<string, { clubId: string; title: string; isHidden: boolean }>();
  private clock = Date.parse('2026-11-10T08:00:00Z');
  constructor(
    private readonly clubs: FakeClubs,
    private readonly posts: FakePosts,
    private readonly users: FakeUsers,
  ) {}

  /** Ajoute un événement signalable (raccourci de test). */
  addEvent(clubId: string, title = 'Soirée jeux') {
    const id = crypto.randomUUID();
    this.events.set(id, { clubId, title, isHidden: false });
    return id;
  }

  async targetExists(type: ReportTargetType, id: string) {
    if (type === 'club') return this.clubs.clubs.some((c) => c.id === id);
    if (type === 'post') return this.posts.posts.some((p) => p.id === id);
    return this.events.has(id);
  }
  async create(reporterId: string, input: ReportInput) {
    const taken = this.reports.some(
      (r) => r.reporterId === reporterId && r.targetType === input.targetType && r.targetId === input.targetId,
    );
    if (taken) return 'duplicate' as const;
    // Horloge croissante : l'ordre « plus ancien d'abord » reste déterministe.
    this.clock += 60_000;
    const report: StoredReport = {
      id: crypto.randomUUID(),
      reporterId,
      ...input,
      status: 'ouvert',
      createdAt: new Date(this.clock).toISOString(),
      handledBy: null,
      handledAt: null,
    };
    this.reports.push(report);
    const { reporterId: _r, handledBy: _b, handledAt: _a, ...dto } = report;
    return dto;
  }

  private target(type: ReportTargetType, id: string): ReportTargetSummary {
    const club = (clubId: string) => this.clubs.clubs.find((c) => c.id === clubId);
    const base = { type, id, title: null, clubId: null, clubName: null, author: null, isHidden: false };
    if (type === 'post') {
      const p = this.posts.posts.find((x) => x.id === id);
      if (!p) return base;
      return { ...base, title: p.title, clubId: p.clubId, clubName: club(p.clubId)?.name ?? null, author: p.author, isHidden: p.isHidden };
    }
    if (type === 'event') {
      const e = this.events.get(id);
      if (!e) return base;
      return { ...base, title: e.title, clubId: e.clubId, clubName: club(e.clubId)?.name ?? null, isHidden: e.isHidden };
    }
    const c = club(id);
    return c ? { ...base, title: c.name, clubId: c.id, clubName: c.name, isHidden: !c.isActive } : base;
  }

  private item(r: StoredReport): ReportQueueItemDto {
    const { reporterId, handledBy: _b, handledAt: _a, ...dto } = r;
    const u = this.users.users.find((x) => x.id === reporterId);
    return {
      ...dto,
      reporter: u ? { id: u.id, firstName: u.firstName, lastName: u.lastName, email: u.email } : null,
      target: this.target(r.targetType, r.targetId),
    };
  }

  async listOpen() {
    return this.reports
      .filter((r) => r.status === 'ouvert')
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((r) => this.item(r));
  }
  async find(id: string) {
    const r = this.reports.find((x) => x.id === id);
    return r ? this.item(r) : null;
  }
  async hideTarget(type: ReportTargetType, id: string) {
    if (type === 'post') this.posts.posts.find((p) => p.id === id)!.isHidden = true;
    else if (type === 'event') this.events.get(id)!.isHidden = true;
    else this.clubs.clubs.find((c) => c.id === id)!.isActive = false;
  }
  async closeOpenFor(type: ReportTargetType, id: string, status: ReportStatus, handledBy: string) {
    const open = this.reports.filter((r) => r.targetType === type && r.targetId === id && r.status === 'ouvert');
    const at = new Date().toISOString();
    for (const r of open) Object.assign(r, { status, handledBy, handledAt: at });
    return open.map((r) => r.id);
  }
}

/** US23 : chiffres clés calculés sur les mêmes tables factices. */
export class FakeStats implements StatsRepository {
  constructor(
    private readonly users: FakeUsers,
    private readonly clubs: FakeClubs,
    private readonly events: FakeEvents,
    private readonly reports: FakeReports,
  ) {}

  async counts() {
    return {
      users: this.users.users.length,
      activeClubs: this.clubs.clubs.filter((c) => c.isActive).length,
      upcomingEvents: this.events.events.filter(
        (e) =>
          e.status === 'planifie' &&
          !e.isHidden &&
          Date.parse(e.startsAt) > Date.now() &&
          !!this.clubs.clubs.find((c) => c.id === e.clubId)?.isActive,
      ).length,
      openReports: this.reports.reports.filter((r) => r.status === 'ouvert').length,
    };
  }
}

/** US14 : les inscriptions elles-mêmes viennent de US12 (autre branche) ; `add` les simule. */
export class FakeRegistrations implements RegistrationRepository {
  registrations: (EventRegistrationDto & { eventId: string })[] = [];
  constructor(private readonly events: FakeEvents) {}

  add(eventId: string, user: StoredUser) {
    this.registrations.push({
      id: crypto.randomUUID(),
      eventId,
      registeredAt: new Date().toISOString(),
      student: { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName },
    });
    this.events.setRegisteredCount(eventId, this.registrations.filter((r) => r.eventId === eventId).length);
  }

  async listByEvent(eventId: string) {
    return this.registrations
      .filter((r) => r.eventId === eventId)
      .map(({ eventId: _, ...r }) => r)
      .sort(compareRegistrations);
  }
}

/** US03, US04, US07, US13 : annuaire et adhésions de l'étudiant, sur les mêmes tables factices. */
export class FakeDirectory implements DirectoryRepository {
  constructor(
    private readonly store: MembershipStore,
    private readonly clubs: FakeClubs,
    private readonly users: FakeUsers,
    private readonly events: FakeEvents,
  ) {}

  private card(club: ClubDto): ClubDetailDto {
    const memberCount = this.store.rows.filter((r) => r.clubId === club.id && r.status === 'accepte').length;
    return { logoUrl: null, bannerUrl: null, ...club, memberCount };
  }

  private dto(r: StoredMembership): MyMembershipDto {
    const club = this.clubs.clubs.find((c) => c.id === r.clubId)!;
    return {
      id: r.id,
      clubId: r.clubId,
      status: r.status,
      role: r.role,
      message: r.message,
      createdAt: r.createdAt,
      decidedAt: r.decidedAt,
      club: { id: club.id, slug: club.slug, name: club.name, category: club.category, isActive: club.isActive },
    };
  }

  async listClubs({ includeInactive }: { includeInactive: boolean }): Promise<ClubCardDto[]> {
    return this.clubs.clubs
      .filter((c) => includeInactive || c.isActive)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((c) => this.card(c));
  }
  async findClubBySlug(slug: string) {
    const club = this.clubs.clubs.find((c) => c.slug === slug);
    return club ? this.card(club) : null;
  }
  async findClubById(id: string) {
    const club = this.clubs.clubs.find((c) => c.id === id);
    return club ? this.card(club) : null;
  }
  async listResponsables(clubId: string) {
    return this.store.rows
      .filter((r) => r.clubId === clubId && r.status === 'accepte' && r.role === 'responsable')
      .map((r) => this.users.student(r.userId))
      .map(({ id, firstName, lastName }) => ({ id, firstName, lastName }))
      .sort((a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName));
  }
  async findMembership(clubId: string, userId: string) {
    const row = this.store.rows.find((r) => r.clubId === clubId && r.userId === userId);
    return row ? this.dto(row) : null;
  }
  async createRequest(clubId: string, userId: string, message: string | null) {
    if (this.store.rows.some((r) => r.clubId === clubId && r.userId === userId)) return 'duplicate' as const;
    return this.dto(
      this.store.add({
        clubId,
        userId,
        status: 'en_attente',
        role: 'membre',
        message,
        createdAt: new Date().toISOString(),
        decidedAt: null,
        decidedBy: null,
      }),
    );
  }
  async reopenRequest(membershipId: string, message: string | null) {
    const row = this.store.rows.find((r) => r.id === membershipId && r.status === 'refuse');
    if (!row) return null;
    Object.assign(row, {
      status: 'en_attente',
      message,
      createdAt: new Date().toISOString(),
      decidedAt: null,
      decidedBy: null,
    });
    return this.dto(row);
  }
  async deleteMembership(membershipId: string) {
    this.store.rows = this.store.rows.filter((r) => r.id !== membershipId);
  }
  async listMembershipsOf(userId: string) {
    return this.store.rows
      .filter((r) => r.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((r) => this.dto(r));
  }
  async registeredEventIds(userId: string) {
    return [...this.events.registrations.entries()].filter(([, users]) => users.has(userId)).map(([id]) => id);
  }
}

/** Jeton de test : `Bearer <clerkId>` ; profils Clerk declares via `profiles`. */
export function setup(profiles: Record<string, Partial<Identity>> = {}, adminEmails: string[] = []) {
  const store = new MembershipStore();
  const users = new FakeUsers(store);
  const clubs = new FakeClubs(store);
  store.isClubActive = (clubId) => clubs.clubs.find((c) => c.id === clubId)?.isActive ?? true;
  const memberships = new FakeMemberships(store, users);
  const members = new FakeMembers(store, users);
  const posts = new FakePosts(users);
  const events = new FakeEvents(clubs);
  const registrations = new FakeRegistrations(events);
  const reports = new FakeReports(clubs, posts, users);
  const directory = new FakeDirectory(store, clubs, users, events);
  const stats = new FakeStats(users, clubs, events, reports);
  /** US19 : blocages de connexion demandés au fournisseur d'identité. */
  const bans: { clerkId: string; banned: boolean }[] = [];
  /** US15 : adresses des images actuellement stockées. */
  const images = new Set<string>();
  /** US25 : e-mails envoyés. */
  const outbox: MailMessage[] = [];
  const deps: Deps = {
    mailer: {
      async send(message) {
        outbox.push(message);
      },
    },
    appUrl: 'http://localhost:4200',
    images: {
      async upload(path) {
        const url = `https://images.test/${path}`;
        images.add(url);
        return url;
      },
      async remove(url) {
        images.delete(url);
      },
    },
    identity: {
      async setBanned(clerkId, banned) {
        bans.push({ clerkId, banned });
      },
      async getClerkId(req) {
        const h = req.headers.authorization;
        return h?.startsWith('Bearer ') ? h.slice(7) : null;
      },
      async fetchProfile(clerkId) {
        return {
          clerkId,
          email: `${clerkId}@fst.utm.tn`,
          emailVerified: true,
          firstName: clerkId,
          lastName: 'Test',
          ...profiles[clerkId],
        };
      },
    },
    users,
    clubs,
    memberships,
    members,
    posts,
    events,
    registrations,
    reports,
    directory,
    stats,
    adminEmails: new Set(adminEmails),
  };
  return {
    app: createApp({ webOrigin: 'http://localhost:4200' }, deps),
    store,
    users,
    clubs,
    memberships,
    members,
    posts,
    events,
    registrations,
    reports,
    stats,
    bans,
    images,
    outbox,
  };
}
