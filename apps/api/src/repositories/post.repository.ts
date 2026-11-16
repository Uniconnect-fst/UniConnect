import type { PostDto, PostInput, Visibility } from '@uniconnect/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { PostRepository } from '../types/domain.js';
import { toPerson, type PersonRow } from './rows.js';

/** L'auteur est joint par author_id (null si son compte a été supprimé). */
const POST_COLUMNS =
  'id,club_id,title,content,image_url,visibility,is_hidden,created_at,updated_at,author:users!author_id(id,first_name,last_name)';

interface PostRow {
  id: string;
  club_id: string;
  title: string;
  content: string;
  image_url: string | null;
  visibility: Visibility;
  is_hidden: boolean;
  created_at: string;
  updated_at: string;
  author: PersonRow | null;
}

const toPost = (row: PostRow): PostDto => ({
  id: row.id,
  clubId: row.club_id,
  title: row.title,
  content: row.content,
  imageUrl: row.image_url,
  visibility: row.visibility,
  isHidden: row.is_hidden,
  author: toPerson(row.author),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

/** Colonnes modifiables d'une annonce. */
const columnsOf = (input: PostInput) => ({
  title: input.title,
  content: input.content,
  image_url: input.imageUrl,
  visibility: input.visibility,
});

export class SupabasePostRepository implements PostRepository {
  constructor(private readonly db: SupabaseClient) {}

  async listByClub(clubId: string, { includeHidden = false } = {}): Promise<PostDto[]> {
    let query = this.db.from('posts').select(POST_COLUMNS).eq('club_id', clubId);
    if (!includeHidden) query = query.eq('is_hidden', false);
    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) throw error;
    return ((data ?? []) as unknown as PostRow[]).map(toPost);
  }

  async create(clubId: string, authorId: string, input: PostInput): Promise<PostDto> {
    const { data, error } = await this.db
      .from('posts')
      .insert({ club_id: clubId, author_id: authorId, ...columnsOf(input) })
      .select(POST_COLUMNS)
      .single();
    if (error) throw error;
    return toPost(data as unknown as PostRow);
  }

  async update(clubId: string, postId: string, input: PostInput, { includeHidden = false } = {}) {
    let query = this.db
      .from('posts')
      .update({ ...columnsOf(input), updated_at: new Date().toISOString() })
      .eq('id', postId)
      .eq('club_id', clubId);
    if (!includeHidden) query = query.eq('is_hidden', false);
    const { data, error } = await query.select(POST_COLUMNS).maybeSingle();
    if (error) throw error;
    return data ? toPost(data as unknown as PostRow) : ('not_found' as const);
  }

  async delete(clubId: string, postId: string, { includeHidden = false } = {}): Promise<boolean> {
    let query = this.db.from('posts').delete().eq('id', postId).eq('club_id', clubId);
    if (!includeHidden) query = query.eq('is_hidden', false);
    const { data, error } = await query.select('id');
    if (error) throw error;
    return (data ?? []).length > 0;
  }
}
