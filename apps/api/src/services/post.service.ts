import type { PostDto, PostInput } from '@uniconnect/shared';
import { HttpError } from '../lib/http-error.js';
import type { Deps } from '../types/domain.js';

const notFound = () => new HttpError(404, 'Annonce introuvable', 'NOT_FOUND');

/** US10 : annonces d'un club. */
export class PostService {
  constructor(private readonly deps: Pick<Deps, 'posts'>) {}

  listByClub(clubId: string): Promise<PostDto[]> {
    return this.deps.posts.listByClub(clubId);
  }

  create(clubId: string, authorId: string, input: PostInput): Promise<PostDto> {
    return this.deps.posts.create(clubId, authorId, input);
  }

  async update(clubId: string, postId: string, input: PostInput): Promise<PostDto> {
    const post = await this.deps.posts.update(clubId, postId, input);
    if (post === 'not_found') throw notFound();
    return post;
  }

  async delete(clubId: string, postId: string): Promise<void> {
    if (!(await this.deps.posts.delete(clubId, postId))) throw notFound();
  }
}
