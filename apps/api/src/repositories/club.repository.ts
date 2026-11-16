import type { ClubDto } from '@uniconnect/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ClubRepository, NewClub } from '../types/domain.js';
import { UNIQUE_VIOLATION } from './supabase-errors.js';

const CLUB_COLUMNS = 'id,slug,name,description,category,is_official,is_active';

function toClub(row: Record<string, unknown>): ClubDto {
  return {
    id: row['id'] as string,
    slug: row['slug'] as string,
    name: row['name'] as string,
    description: row['description'] as string,
    category: row['category'] as ClubDto['category'],
    isOfficial: row['is_official'] as boolean,
    isActive: row['is_active'] as boolean,
  };
}

export class SupabaseClubRepository implements ClubRepository {
  constructor(private readonly db: SupabaseClient) {}

  async createWithResponsable(club: NewClub): Promise<ClubDto | 'slug_taken'> {
    const { data, error } = await this.db.rpc('create_club_with_responsable', {
      p_name: club.name,
      p_slug: club.slug,
      p_description: club.description,
      p_category: club.category,
      p_is_official: club.isOfficial,
      p_created_by: club.createdBy,
      p_responsable_id: club.responsableId,
    });
    if (error) {
      if (error.code === UNIQUE_VIOLATION) return 'slug_taken';
      throw error;
    }
    return toClub(data as Record<string, unknown>);
  }

  async findByIds(ids: readonly string[]): Promise<ClubDto[]> {
    if (ids.length === 0) return [];
    const { data, error } = await this.db.from('clubs').select(CLUB_COLUMNS).in('id', [...ids]).order('name');
    if (error) throw error;
    return (data ?? []).map((row) => toClub(row as Record<string, unknown>));
  }
}
