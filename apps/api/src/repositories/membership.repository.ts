import type { MembershipRequestDto } from '@uniconnect/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { MembershipDecision, MembershipRepository } from '../types/domain.js';

/** L'etudiant est joint par la colonne user_id (memberships a deux cles vers users : user_id et decided_by). */
const REQUEST_COLUMNS =
  'id,club_id,status,message,created_at,decided_at,student:users!user_id(id,email,first_name,last_name,filiere,niveau)';

interface RequestRow {
  id: string;
  club_id: string;
  status: MembershipRequestDto['status'];
  message: string | null;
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

function toRequest(row: RequestRow): MembershipRequestDto {
  return {
    id: row.id,
    clubId: row.club_id,
    status: row.status,
    message: row.message,
    createdAt: row.created_at,
    decidedAt: row.decided_at,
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

export class SupabaseMembershipRepository implements MembershipRepository {
  constructor(private readonly db: SupabaseClient) {}

  async listPending(clubId: string): Promise<MembershipRequestDto[]> {
    const { data, error } = await this.db
      .from('memberships')
      .select(REQUEST_COLUMNS)
      .eq('club_id', clubId)
      .eq('status', 'en_attente')
      .order('created_at');
    if (error) throw error;
    return ((data ?? []) as unknown as RequestRow[]).map(toRequest);
  }

  async decide(clubId: string, requestId: string, decision: MembershipDecision, decidedBy: string) {
    // Mise a jour conditionnelle : seule une demande encore en attente peut etre tranchee,
    // ce qui evite qu'une double decision (deux responsables en meme temps) ecrase la premiere.
    const { data, error } = await this.db
      .from('memberships')
      .update({ status: decision, decided_by: decidedBy, decided_at: new Date().toISOString() })
      .eq('id', requestId)
      .eq('club_id', clubId)
      .eq('status', 'en_attente')
      .select(REQUEST_COLUMNS)
      .maybeSingle();
    if (error) throw error;
    if (data) return toRequest(data as unknown as RequestRow);

    const existing = await this.db
      .from('memberships')
      .select('id')
      .eq('id', requestId)
      .eq('club_id', clubId)
      .maybeSingle();
    if (existing.error) throw existing.error;
    return existing.data ? 'already_decided' : 'not_found';
  }
}
