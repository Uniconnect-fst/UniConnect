import type { ClubDto } from '@uniconnect/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ClubProfilePatch, ClubRepository, NewClub } from '../types/domain.js';
import { UNIQUE_VIOLATION } from './rows.js';

const CLUB_COLUMNS = 'id,slug,name,description,category,is_official,is_active';

interface ClubRow {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: ClubDto['category'];
  is_official: boolean;
  is_active: boolean;
}

const toClub = (row: ClubRow): ClubDto => ({
  id: row.id,
  slug: row.slug,
  name: row.name,
  description: row.description,
  category: row.category,
  isOfficial: row.is_official,
  isActive: row.is_active,
});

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
    return toClub(data as ClubRow);
  }

  async findByIds(ids: readonly string[]): Promise<ClubDto[]> {
    if (ids.length === 0) return [];
    const { data, error } = await this.db.from('clubs').select(CLUB_COLUMNS).in('id', [...ids]).order('name');
    if (error) throw error;
    return ((data ?? []) as ClubRow[]).map(toClub);
  }

  async updateProfile(id: string, { description, category, logoUrl, bannerUrl }: ClubProfilePatch): Promise<void> {
    // Un champ `undefined` n'est pas envoyé : il garde sa valeur.
    const { error } = await this.db
      .from('clubs')
      .update({ description, category, logo_url: logoUrl, banner_url: bannerUrl, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) throw error;
  }

  async setActive(id: string, isActive: boolean): Promise<ClubDto | null> {
    const { data, error } = await this.db
      .from('clubs')
      .update({ is_active: isActive, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select(CLUB_COLUMNS)
      .maybeSingle();
    if (error) throw error;
    return data ? toClub(data as ClubRow) : null;
  }
}
