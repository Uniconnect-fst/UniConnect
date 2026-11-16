import type { ClubMemberDto, MembershipRole } from '@uniconnect/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { MemberRepository } from '../types/domain.js';

/** Membre joint par user_id (memberships a deux cles vers users : user_id et decided_by). */
const MEMBER_COLUMNS =
  'id,club_id,role,created_at,decided_at,student:users!user_id(id,email,first_name,last_name,filiere,niveau)';

interface MemberRow {
  id: string;
  club_id: string;
  role: MembershipRole;
  created_at: string;
  decided_at: string | null;
  student: {
    id: string;
    email: string;
    first_name: string;
    last_name: string;
    filiere: string | null;
    niveau: string | null;
  };
}

function toMember(row: MemberRow): ClubMemberDto {
  return {
    id: row.id,
    clubId: row.club_id,
    role: row.role,
    joinedAt: row.decided_at ?? row.created_at,
    student: {
      id: row.student.id,
      email: row.student.email,
      firstName: row.student.first_name,
      lastName: row.student.last_name,
      filiere: row.student.filiere,
      niveau: row.student.niveau,
    },
  };
}

/** Responsables d'abord, puis ordre alphabétique (nom, prénom). */
export function compareMembers(a: ClubMemberDto, b: ClubMemberDto): number {
  if (a.role !== b.role) return a.role === 'responsable' ? -1 : 1;
  return (
    a.student.lastName.localeCompare(b.student.lastName, 'fr') ||
    a.student.firstName.localeCompare(b.student.firstName, 'fr')
  );
}

export class SupabaseMemberRepository implements MemberRepository {
  constructor(private readonly db: SupabaseClient) {}

  async listByClub(clubId: string): Promise<ClubMemberDto[]> {
    const { data, error } = await this.db
      .from('memberships')
      .select(MEMBER_COLUMNS)
      .eq('club_id', clubId)
      .eq('status', 'accepte');
    if (error) throw error;
    return ((data ?? []) as unknown as MemberRow[]).map(toMember).sort(compareMembers);
  }

  async find(clubId: string, memberId: string): Promise<ClubMemberDto | null> {
    const { data, error } = await this.db
      .from('memberships')
      .select(MEMBER_COLUMNS)
      .eq('id', memberId)
      .eq('club_id', clubId)
      .eq('status', 'accepte')
      .maybeSingle();
    if (error) throw error;
    return data ? toMember(data as unknown as MemberRow) : null;
  }

  async setRole(clubId: string, memberId: string, role: MembershipRole): Promise<ClubMemberDto | null> {
    const { data, error } = await this.db
      .from('memberships')
      .update({ role })
      .eq('id', memberId)
      .eq('club_id', clubId)
      .eq('status', 'accepte')
      .select(MEMBER_COLUMNS)
      .maybeSingle();
    if (error) throw error;
    return data ? toMember(data as unknown as MemberRow) : null;
  }

  async remove(clubId: string, memberId: string): Promise<boolean> {
    const { data, error } = await this.db
      .from('memberships')
      .delete()
      .eq('id', memberId)
      .eq('club_id', clubId)
      .eq('status', 'accepte')
      .select('id');
    if (error) throw error;
    return (data ?? []).length > 0;
  }

  async countResponsables(clubId: string): Promise<number> {
    const { count, error } = await this.db
      .from('memberships')
      .select('id', { count: 'exact', head: true })
      .eq('club_id', clubId)
      .eq('status', 'accepte')
      .eq('role', 'responsable');
    if (error) throw error;
    return count ?? 0;
  }

  async isMember(clubId: string, userId: string): Promise<boolean> {
    const { count, error } = await this.db
      .from('memberships')
      .select('id', { count: 'exact', head: true })
      .eq('club_id', clubId)
      .eq('user_id', userId)
      .eq('status', 'accepte');
    if (error) throw error;
    return (count ?? 0) > 0;
  }

  async clubIdsOf(userId: string): Promise<string[]> {
    const { data, error } = await this.db
      .from('memberships')
      .select('club_id')
      .eq('user_id', userId)
      .eq('status', 'accepte');
    if (error) throw error;
    return ((data ?? []) as { club_id: string }[]).map((row) => row.club_id);
  }
}
