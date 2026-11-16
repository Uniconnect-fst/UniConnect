import type { ClubDto, CurrentUser, StudentSummary, UserRole } from '@uniconnect/shared';
import { createApp } from '../src/app.js';
import type { ClubRepository, Deps, Identity, NewClub, UserRepository } from '../src/domain.js';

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
}

/** Jeton de test : `Bearer <clerkId>` ; profils Clerk declares via `profiles`. */
export function setup(profiles: Record<string, Partial<Identity>> = {}, adminEmails: string[] = []) {
  const users = new FakeUsers();
  const clubs = new FakeClubs(users);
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
    adminEmails: new Set(adminEmails),
  };
  return { app: createApp({ webOrigin: 'http://localhost:4200' }, deps), users, clubs };
}