import type {
  ClubDto,
  CurrentUser,
  DecideMembershipInput,
  MembershipRequestDto,
  PostDto,
  PostInput,
  StudentSummary,
  UserRole,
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
  /** Clubs correspondant aux ids donnes, tries par nom. */
  findByIds(ids: readonly string[]): Promise<ClubDto[]>;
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

export interface PostRepository {
  /** US10 : annonces non masquées d'un club, de la plus récente à la plus ancienne. */
  listByClub(clubId: string): Promise<PostDto[]>;
  create(clubId: string, authorId: string, input: PostInput): Promise<PostDto>;
  /** 'not_found' si l'annonce n'existe pas dans ce club. */
  update(clubId: string, postId: string, input: PostInput): Promise<PostDto | 'not_found'>;
  /** false si l'annonce n'existe pas dans ce club. */
  delete(clubId: string, postId: string): Promise<boolean>;
}

/** Dépendances externes injectées dans l'application (réelles en production, factices en test). */
export interface Deps {
  identity: IdentityProvider;
  users: UserRepository;
  clubs: ClubRepository;
  memberships: MembershipRepository;
  posts: PostRepository;
  /** E-mails promus administrateur a leur premiere connexion (amorcage). */
  adminEmails: ReadonlySet<string>;
}