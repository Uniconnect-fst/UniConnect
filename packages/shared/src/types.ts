import type {
  ClubCategory,
  MembershipRole,
  MembershipStatus,
  ReportReason,
  ReportStatus,
  ReportTargetType,
  UserRole,
  UserStatus,
  Visibility,
} from './enums.js';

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
  author: { id: string; firstName: string; lastName: string } | null;
  createdAt: string;
  updatedAt: string;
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

/** Corps d'erreur uniforme de l'API. */
export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}