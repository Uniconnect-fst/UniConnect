import { canSeeContent, type CurrentUser, type PostDto, type PostInput } from '@uniconnect/shared';
import { HttpError } from '../lib/http-error.js';
import type { Deps } from '../types/domain.js';

/** US22 : un contenu masqué n'est plus visible que des administrateurs. */
const isAdmin = (viewer: CurrentUser | null) => viewer?.role === 'administrateur' && viewer.status === 'actif';

const notFound = () => new HttpError(404, 'Annonce introuvable', 'NOT_FOUND');

/** US10 : annonces d'un club ; US16 : visibilité « public » / « membres ». */
export class PostService {
  constructor(private readonly deps: Pick<Deps, 'posts' | 'members' | 'clubs'>) {}

  /** Toutes les annonces (espace « Gérer mon club ») ; US22 : les masquées seulement pour un administrateur. */
  listByClub(clubId: string, viewer: CurrentUser): Promise<PostDto[]> {
    return this.deps.posts.listByClub(clubId, { includeHidden: isAdmin(viewer) });
  }

  /**
   * US16 : annonces visibles par `viewer` (null = visiteur non connecté).
   * Les annonces « membres » ne sont renvoyées qu'aux membres du club et aux administrateurs.
   */
  async listVisible(clubId: string, viewer: CurrentUser | null): Promise<PostDto[]> {
    // US22 : un club désactivé par l'administration n'est plus visible que des administrateurs.
    const [club] = await this.deps.clubs.findByIds([clubId]);
    if (!club || (!club.isActive && !isAdmin(viewer))) {
      throw new HttpError(404, 'Club introuvable', 'NOT_FOUND');
    }
    const posts = await this.deps.posts.listByClub(clubId, { includeHidden: isAdmin(viewer) });
    if (posts.every((p) => p.visibility === 'public')) return posts;
    const isClubMember =
      !!viewer && (viewer.managedClubIds.includes(clubId) || (await this.deps.members.isMember(clubId, viewer.id)));
    const reader = viewer ? { ...viewer, isClubMember } : null;
    return posts.filter((p) => canSeeContent(p.visibility, reader));
  }

  create(clubId: string, authorId: string, input: PostInput): Promise<PostDto> {
    return this.deps.posts.create(clubId, authorId, input);
  }

  /** US22 : une annonce masquée ne peut plus être modifiée ni supprimée que par un administrateur. */
  async update(clubId: string, postId: string, input: PostInput, actor: CurrentUser): Promise<PostDto> {
    const post = await this.deps.posts.update(clubId, postId, input, { includeHidden: isAdmin(actor) });
    if (post === 'not_found') throw notFound();
    return post;
  }

  async delete(clubId: string, postId: string, actor: CurrentUser): Promise<void> {
    if (!(await this.deps.posts.delete(clubId, postId, { includeHidden: isAdmin(actor) }))) throw notFound();
  }
}
