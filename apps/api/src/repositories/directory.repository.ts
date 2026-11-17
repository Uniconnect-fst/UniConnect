import type { ClubCardDto, ClubDetailDto, MyMembershipDto, PersonDto } from '@uniconnect/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { DirectoryRepository } from '../types/domain.js';
import { UNIQUE_VIOLATION, toPerson, type PersonRow } from './rows.js';

const CLUB_COLUMNS = 'id,slug,name,description,category,is_official,is_active,logo_url,banner_url';
const MEMBERSHIP_COLUMNS =
  'id,club_id,status,role,message,created_at,decided_at,club:clubs(id,slug,name,category,is_active)';

interface ClubRow {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: ClubCardDto['category'];
  is_official: boolean;
  is_active: boolean;
  logo_url: string | null;
  banner_url: string | null;
}

interface MembershipRow {
  id: string;
  club_id: string;
  status: MyMembershipDto['status'];
  role: MyMembershipDto['role'];
  message: string | null;
  created_at: string;
  decided_at: string | null;
  club: { id: string; slug: string; name: string; category: ClubCardDto['category']; is_active: boolean };
}

const toClub = (row: ClubRow, memberCount: number): ClubDetailDto => ({
  id: row.id,
  slug: row.slug,
  name: row.name,
  description: row.description,
  category: row.category,
  isOfficial: row.is_official,
  isActive: row.is_active,
  logoUrl: row.logo_url,
  bannerUrl: row.banner_url,
  memberCount,
});

const toMembership = (row: MembershipRow): MyMembershipDto => ({
  id: row.id,
  clubId: row.club_id,
  status: row.status,
  role: row.role,
  message: row.message,
  createdAt: row.created_at,
  decidedAt: row.decided_at,
  club: {
    id: row.club.id,
    slug: row.club.slug,
    name: row.club.name,
    category: row.club.category,
    isActive: row.club.is_active,
  },
});

export class SupabaseDirectoryRepository implements DirectoryRepository {
  constructor(private readonly db: SupabaseClient) {}

  private async countMembers(clubId: string): Promise<number> {
    const { count, error } = await this.db
      .from('memberships')
      .select('id', { count: 'exact', head: true })
      .eq('club_id', clubId)
      .eq('status', 'accepte');
    if (error) throw error;
    return count ?? 0;
  }

  async listClubs({ includeInactive }: { includeInactive: boolean }): Promise<ClubCardDto[]> {
    let query = this.db.from('clubs').select(CLUB_COLUMNS).order('name');
    if (!includeInactive) query = query.eq('is_active', true);
    const [clubs, members] = await Promise.all([
      query,
      this.db.from('memberships').select('club_id').eq('status', 'accepte').limit(10_000),
    ]);
    if (clubs.error) throw clubs.error;
    if (members.error) throw members.error;
    const counts = new Map<string, number>();
    for (const { club_id } of (members.data ?? []) as { club_id: string }[]) {
      counts.set(club_id, (counts.get(club_id) ?? 0) + 1);
    }
    return ((clubs.data ?? []) as ClubRow[]).map((row) => toClub(row, counts.get(row.id) ?? 0));
  }

  private async findClub(column: 'slug' | 'id', value: string): Promise<ClubDetailDto | null> {
    const { data, error } = await this.db.from('clubs').select(CLUB_COLUMNS).eq(column, value).maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const row = data as ClubRow;
    return toClub(row, await this.countMembers(row.id));
  }

  findClubBySlug(slug: string) {
    return this.findClub('slug', slug);
  }

  findClubById(id: string) {
    return this.findClub('id', id);
  }

  async listResponsables(clubId: string): Promise<PersonDto[]> {
    const { data, error } = await this.db
      .from('memberships')
      .select('person:users!user_id(id,first_name,last_name)')
      .eq('club_id', clubId)
      .eq('status', 'accepte')
      .eq('role', 'responsable');
    if (error) throw error;
    return ((data ?? []) as unknown as { person: PersonRow | null }[])
      .map((row) => toPerson(row.person))
      .filter((p): p is PersonDto => p !== null)
      .sort((a, b) => a.lastName.localeCompare(b.lastName, 'fr') || a.firstName.localeCompare(b.firstName, 'fr'));
  }

  async findMembership(clubId: string, userId: string): Promise<MyMembershipDto | null> {
    const { data, error } = await this.db
      .from('memberships')
      .select(MEMBERSHIP_COLUMNS)
      .eq('club_id', clubId)
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw error;
    return data ? toMembership(data as unknown as MembershipRow) : null;
  }

  async createRequest(clubId: string, userId: string, message: string | null) {
    const { data, error } = await this.db
      .from('memberships')
      .insert({ club_id: clubId, user_id: userId, message, status: 'en_attente', role: 'membre' })
      .select(MEMBERSHIP_COLUMNS)
      .single();
    if (error) {
      // Contrainte d'unicité (club, étudiant) : une seule demande par club, même en cas de double clic.
      if (error.code === UNIQUE_VIOLATION) return 'duplicate' as const;
      throw error;
    }
    return toMembership(data as unknown as MembershipRow);
  }

  async reopenRequest(membershipId: string, message: string | null): Promise<MyMembershipDto | null> {
    const { data, error } = await this.db
      .from('memberships')
      .update({
        status: 'en_attente',
        message,
        created_at: new Date().toISOString(),
        decided_by: null,
        decided_at: null,
      })
      .eq('id', membershipId)
      .eq('status', 'refuse')
      .select(MEMBERSHIP_COLUMNS)
      .maybeSingle();
    if (error) throw error;
    return data ? toMembership(data as unknown as MembershipRow) : null;
  }

  async deleteMembership(membershipId: string): Promise<void> {
    const { error } = await this.db.from('memberships').delete().eq('id', membershipId);
    if (error) throw error;
  }

  async listMembershipsOf(userId: string): Promise<MyMembershipDto[]> {
    const { data, error } = await this.db
      .from('memberships')
      .select(MEMBERSHIP_COLUMNS)
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return ((data ?? []) as unknown as MembershipRow[]).map(toMembership);
  }

  async registeredEventIds(userId: string): Promise<string[]> {
    const { data, error } = await this.db.from('event_registrations').select('event_id').eq('user_id', userId);
    if (error) throw error;
    return ((data ?? []) as { event_id: string }[]).map((row) => row.event_id);
  }
}