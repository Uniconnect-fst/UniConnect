import type { MembershipRequestDto } from '@uniconnect/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { MembershipDecision, MembershipRepository } from '../types/domain.js';
import { STUDENT_EMBED, toStudent, type StudentRow } from './rows.js';

const REQUEST_COLUMNS = `id,club_id,status,message,created_at,decided_at,${STUDENT_EMBED}`;

interface RequestRow {
  id: string;
  club_id: string;
  status: MembershipRequestDto['status'];
  message: string | null;
  created_at: string;
  decided_at: string | null;
  student: StudentRow;
}

const toRequest = (row: RequestRow): MembershipRequestDto => ({
  id: row.id,
  clubId: row.club_id,
  status: row.status,
  message: row.message,
  createdAt: row.created_at,
  decidedAt: row.decided_at,
  student: toStudent(row.student),
});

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
    // Mise à jour conditionnelle : seule une demande encore en attente peut être tranchée,
    // ce qui évite qu'une double décision (deux responsables en même temps) écrase la première.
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

    const existing = await this.db.from('memberships').select('id').eq('id', requestId).eq('club_id', clubId).maybeSingle();
    if (existing.error) throw existing.error;
    return existing.data ? 'already_decided' : 'not_found';
  }
}
