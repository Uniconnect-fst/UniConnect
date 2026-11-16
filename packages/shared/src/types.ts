import type { ClubCategory, UserRole, UserStatus } from './enums.js';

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

/** Corps d'erreur uniforme de l'API. */
export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}