import type { UserRole, UserStatus, Visibility } from './enums.js';

/**
 * Source unique des regles de permissions, utilisee par l'API (autorite) et le front (affichage).
 * Toute nouvelle action doit etre ajoutee ici avec ses tests.
 */
export type Action =
  | 'nav:mon-espace'
  | 'nav:gerer-club'
  | 'nav:administration'
  | 'club:create'
  | 'user:search'
  | 'club:manage'
  | 'event:register'
  | 'membership:request'
  | 'report:create'
  | 'report:handle'
  | 'user:manage'
  | 'stats:view'
  | 'club:toggle'
  | 'notifications:read'
  | 'profile:edit';

export interface Actor {
  role: UserRole;
  status: UserStatus;
  managedClubIds: readonly string[];
}

export interface Resource {
  clubId?: string;
}

export function can(actor: Actor | null | undefined, action: Action, resource: Resource = {}): boolean {
  if (!actor || actor.status !== 'actif') return false;
  const isAdmin = actor.role === 'administrateur';
  switch (action) {
    case 'nav:mon-espace':
      return actor.role === 'etudiant';
    case 'nav:gerer-club':
      return actor.managedClubIds.length > 0;
    case 'nav:administration':
    case 'club:create':
    case 'user:search':
    case 'report:handle': // US22
    case 'user:manage': // US19
    case 'stats:view': // US23
    case 'club:toggle': // US18
      return isAdmin;
    case 'notifications:read': // US25
      return true;
    case 'club:manage':
      return isAdmin || (resource.clubId !== undefined && actor.managedClubIds.includes(resource.clubId));
    case 'event:register':
      // US12 : l'inscription aux événements est réservée aux étudiants (responsables de club compris).
      return actor.role === 'etudiant';
    case 'membership:request':
      // US07 : demander à rejoindre un club, annuler sa demande ou quitter le club : réservé aux étudiants.
      return actor.role === 'etudiant';
    case 'profile:edit':
      // US24 : chaque étudiant modifie son propre profil.
      return actor.role === 'etudiant';
    case 'report:create':
      // US21 : tout utilisateur connecté (et actif) peut signaler un contenu.
      return true;
  }
}

/** Lecteur d'un contenu de club : null pour un visiteur non connecté. */
export interface ContentViewer extends Actor {
  /** Membre accepté du club qui publie le contenu (les responsables en font partie). */
  isClubMember: boolean;
}

/**
 * US16 : un contenu « membres » (annonce, événement) n'est visible que des membres du club,
 * de ses responsables et des administrateurs ; un contenu « public » l'est de tous.
 */
export function canSeeContent(visibility: Visibility, viewer: ContentViewer | null | undefined): boolean {
  if (visibility === 'public') return true;
  if (!viewer || viewer.status !== 'actif') return false;
  return viewer.isClubMember || viewer.role === 'administrateur';
}
