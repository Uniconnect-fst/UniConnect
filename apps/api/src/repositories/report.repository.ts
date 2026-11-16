import type { ReportDto, ReportInput, ReportTargetType } from '@uniconnect/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ReportRepository } from '../types/domain.js';
import { UNIQUE_VIOLATION } from './supabase-errors.js';

const REPORT_COLUMNS = 'id,target_type,target_id,reason,comment,status,created_at';

/** Table contenant chaque type de contenu signalable. */
const TARGET_TABLES: Record<ReportTargetType, string> = {
  post: 'posts',
  event: 'events',
  club: 'clubs',
};

interface ReportRow {
  id: string;
  target_type: ReportDto['targetType'];
  target_id: string;
  reason: ReportDto['reason'];
  comment: string | null;
  status: ReportDto['status'];
  created_at: string;
}

function toReport(row: ReportRow): ReportDto {
  return {
    id: row.id,
    targetType: row.target_type,
    targetId: row.target_id,
    reason: row.reason,
    comment: row.comment,
    status: row.status,
    createdAt: row.created_at,
  };
}

export class SupabaseReportRepository implements ReportRepository {
  constructor(private readonly db: SupabaseClient) {}

  async targetExists(type: ReportTargetType, id: string): Promise<boolean> {
    const { count, error } = await this.db
      .from(TARGET_TABLES[type])
      .select('id', { count: 'exact', head: true })
      .eq('id', id);
    if (error) throw error;
    return (count ?? 0) > 0;
  }

  async create(reporterId: string, input: ReportInput): Promise<ReportDto | 'duplicate'> {
    const { data, error } = await this.db
      .from('reports')
      .insert({
        reporter_id: reporterId,
        target_type: input.targetType,
        target_id: input.targetId,
        reason: input.reason,
        comment: input.comment,
      })
      .select(REPORT_COLUMNS)
      .single();
    if (error) {
      // Contrainte unique (reporter_id, target_type, target_id) : déjà signalé par cet utilisateur.
      if (error.code === UNIQUE_VIOLATION) return 'duplicate';
      throw error;
    }
    return toReport(data as ReportRow);
  }
}
