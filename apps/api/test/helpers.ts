import type {
  ClubDto,
  CurrentUser,
  MembershipRequestDto,
  PostDto,
  PostInput,
  StudentSummary,
  UserRole,
} from '@uniconnect/shared';
import { createApp } from '../src/app.js';
import type {
  ClubRepository,
  Deps,
  Identity,
  MembershipDecision,
  MembershipRepository,
  NewClub,
  PostRepository,
  UserRepository,
} from '../src/types/domain.js';

export class FakeUsers implements UserRepository {
  users: (CurrentUser & { clerkId: string })[] = [];
  async findByClerkId(clerkId: string) {
    return this.users.find((u) => u.clerkId === clerkId) ?? null;
  }
  async findById(id: string) {
    return this.users.find((u) => u.id === id) ?? null;
  }
  async create(identity: Identity, role: UserRole) {
    const user = {
      id: crypto.randomUUID(),
      clerkId: identity.clerkId,
      email: identity.email,
      firstName: identity.firstName,
      lastName: identity.lastName,
      role,
      status: 'actif' as const,
      managedClubIds: [],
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
}

export class FakeClubs implements ClubRepository {
  clubs: ClubDto[] = [];
  constructor(private readonly users: FakeUsers) {}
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
    this.users.users.find((u) => u.id === club.responsableId)?.managedClubIds.push(dto.id);
    return dto;
  }
  async findByIds(ids: readonly string[]) {
    return this.clubs.filter((c) => ids.includes(c.id)).sort((a, b) => a.name.localeCompare(b.name));
  }
}

type StoredMembership = MembershipRequestDto & { decidedBy: string | null };

export class FakeMemberships implements MembershipRepository {
  rows: StoredMembership[] = [];
  constructor(private readonly users: FakeUsers) {}

  /** Simule une demande deposee par un etudiant (US07, portee par une autre US). */
  addRequest(clubId: string, userId: string, message: string | null = null, createdAt = new Date().toISOString()) {
    const u = this.users.users.find((x) => x.id === userId)!;
    const row: StoredMembership = {
      id: crypto.randomUUID(),
      clubId,
      status: 'en_attente',
      message,
      createdAt,
      decidedAt: null,
      decidedBy: null,
      student: { id: u.id, email: u.email, firstName: u.firstName, lastName: u.lastName, filiere: null, niveau: null },
    };
    this.rows.push(row);
    return row;
  }

  private dto({ decidedBy: _, ...rest }: StoredMembership): MembershipRequestDto {
    return rest;
  }

  async listPending(clubId: string) {
    return this.rows
      .filter((r) => r.clubId === clubId && r.status === 'en_attente')
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((r) => this.dto(r));
  }

  async decide(clubId: string, requestId: string, decision: MembershipDecision, decidedBy: string) {
    const row = this.rows.find((r) => r.id === requestId && r.clubId === clubId);
    if (!row) return 'not_found' as const;
    if (row.status !== 'en_attente') return 'already_decided' as const;
    row.status = decision;
    row.decidedBy = decidedBy;
    row.decidedAt = new Date().toISOString();
    return this.dto(row);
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

  async listByClub(clubId: string) {
    return this.posts.filter((p) => p.clubId === clubId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async create(clubId: string, authorId: string, input: PostInput) {
    const u = this.users.users.find((x) => x.id === authorId)!;
    const at = this.now();
    const post: PostDto = {
      id: crypto.randomUUID(),
      clubId,
      ...input,
      author: { id: u.id, firstName: u.firstName, lastName: u.lastName },
      createdAt: at,
      updatedAt: at,
    };
    this.posts.push(post);
    return post;
  }
  async update(clubId: string, postId: string, input: PostInput) {
    const post = this.posts.find((p) => p.id === postId && p.clubId === clubId);
    if (!post) return 'not_found' as const;
    Object.assign(post, input, { updatedAt: this.now() });
    return post;
  }
  async delete(clubId: string, postId: string) {
    const before = this.posts.length;
    this.posts = this.posts.filter((p) => !(p.id === postId && p.clubId === clubId));
    return this.posts.length < before;
  }
}

/** Jeton de test : `Bearer <clerkId>` ; profils Clerk declares via `profiles`. */
export function setup(profiles: Record<string, Partial<Identity>> = {}, adminEmails: string[] = []) {
  const users = new FakeUsers();
  const clubs = new FakeClubs(users);
  const memberships = new FakeMemberships(users);
  const posts = new FakePosts(users);
  const deps: Deps = {
    identity: {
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
    posts,
    adminEmails: new Set(adminEmails),
  };
  return { app: createApp({ webOrigin: 'http://localhost:4200' }, deps), users, clubs, memberships, posts };
}