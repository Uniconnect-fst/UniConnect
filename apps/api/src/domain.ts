import type { ClubDto, CurrentUser, StudentSummary, UserRole } from '@uniconnect/shared';
import type { Request } from 'express';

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
}

export interface UserRepository {
  findByClerkId(clerkId: string): Promise<CurrentUser | null>;
  findById(id: string): Promise<CurrentUser | null>;
  create(identity: Identity, role: UserRole): Promise<CurrentUser>;
  searchStudents(query: string): Promise<StudentSummary[]>;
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
}

export interface Deps {
  identity: IdentityProvider;
  users: UserRepository;
  clubs: ClubRepository;
  /** E-mails promus administrateur a leur premiere connexion (amorcage). */
  adminEmails: ReadonlySet<string>;
}