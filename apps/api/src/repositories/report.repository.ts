import type {
  ReportDto,
  ReportInput,
  ReportQueueItemDto,
  ReportStatus,
  ReportTargetSummary,
  ReportTargetType,
} from '@uniconnect/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ReportRepository } from '../types/domain.js';
import { toPerson, UNIQUE_VIOLATION, type PersonRow } from './rows.js';

const REPORT_COLUMNS = 'id,target_type,target_id,reason,comment,status,created_at';
/** US22 : l'auteur du signalement est joint par reporter_id (la table a aussi handled_by vers users). */
const QUEUE_COLUMNS = `${REPORT_COLUMNS},reporter:users!reporter_id(id,first_name,last_name,email)`;

/** Table de chaque type de contenu signalable, et colonnes lues pour le résumer (US22). */
const TARGETS: Record<ReportTargetType, { table: string; columns: string }> = {
  post: {
    table: 'posts',
    columns: 'id,title,club_id,is_hidden,club:clubs(name),author:users!author_id(id,first_name,last_name)',
  },
  event: { table: 'events', columns: 'id,title,club_id,is_hidden,club:clubs(name)' },
  club: { table: 'clubs', columns: 'id,name,is_active' },
};

interface ReportRow {
  id: string;
  target_type: ReportTargetType;
  target_id: string;
  reason: ReportDto['reason'];
  comment: string | null;
  status: ReportStatus;
  created_at: string;
  reporter?: (PersonRow & { email: string }) | null;
}

/** Ligne d'annonce, d'événement ou de club (selon `TARGETS`). */
interface TargetRow {
  id: string;
  title?: string;
  name?: string;
  club_id?: string;
  club?: { name: string } | null;
  author?: PersonRow | null;
  is_hidden?: boolean;
  is_active?: boolean;
}

const toReport = (row: ReportRow): ReportDto => ({
  id: row.id,
  targetType: row.target_type,
  targetId: row.target_id,
  reason: row.reason,
  comment: row.comment,
  status: row.status,
  createdAt: row.created_at,
});

function toTarget(type: ReportTargetType, id: string, row: TargetRow | undefined): ReportTargetSummary {
  // Contenu supprimé depuis le signalement.
  if (!row) return { type, id, title: null, clubId: null, clubName: null, author: null, isHidden: false };
  if (type === 'club') {
    return { type, id, title: row.name!, clubId: id, clubName: row.name!, author: null, isHidden: !row.is_active };
  }
  return {
    type,
    id,
    title: row.title!,
    clubId: row.club_id!,
    clubName: row.club?.name ?? null,
    author: toPerson(row.author ?? null),
    isHidden: row.is_hidden!,
  };
}

export class SupabaseReportRepository implements ReportRepository {
  constructor(private readonly db: SupabaseClient) {}

  async targetExists(type: ReportTargetType, id: string): Promise<boolean> {
    const { count, error } = await this.db
      .from(TARGETS[type].table)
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

  async listOpen(): Promise<ReportQueueItemDto[]> {
    const { data, error } = await this.db
      .from('reports')
      .select(QUEUE_COLUMNS)
      .eq('status', 'ouvert')
      .order('created_at', { ascending: true });
    if (error) throw error;
    return this.withTargets((data ?? []) as unknown as ReportRow[]);
  }

  async find(id: string): Promise<ReportQueueItemDto | null> {
    const { data, error } = await this.db.from('reports').select(QUEUE_COLUMNS).eq('id', id).maybeSingle();
    if (error) throw error;
    return data ? (await this.withTargets([data as unknown as ReportRow]))[0]! : null;
  }

  async hideTarget(type: ReportTargetType, id: string): Promise<void> {
    // Un club « masqué » est désactivé : il n'est plus proposé au public.
    const change = type === 'club' ? { is_active: false } : { is_hidden: true };
    const { error } = await this.db
      .from(TARGETS[type].table)
      .update({ ...change, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) throw error;
  }

  async closeOpenFor(type: ReportTargetType, id: string, status: ReportStatus, handledBy: string) {
    const { data, error } = await this.db
      .from('reports')
      .update({ status, handled_by: handledBy, handled_at: new Date().toISOString() })
      .eq('target_type', type)
      .eq('target_id', id)
      .eq('status', 'ouvert')
      .select('id');
    if (error) throw error;
    return (data ?? []).map((r) => r.id as string);
  }

  /** Joint à chaque signalement un résumé du contenu visé (une requête par type de contenu). */
  private async withTargets(rows: ReportRow[]): Promise<ReportQueueItemDto[]> {
    const found = new Map<string, TargetRow>();
    await Promise.all(
      (Object.keys(TARGETS) as ReportTargetType[]).map(async (type) => {
        const ids = [...new Set(rows.filter((r) => r.target_type === type).map((r) => r.target_id))];
        if (ids.length === 0) return;
        const { data, error } = await this.db.from(TARGETS[type].table).select(TARGETS[type].columns).in('id', ids);
        if (error) throw error;
        for (const row of (data ?? []) as unknown as TargetRow[]) found.set(`${type}:${row.id}`, row);
      }),
    );
    return rows.map((row) => ({
      ...toReport(row),
      reporter: row.reporter ? { ...toPerson(row.reporter)!, email: row.reporter.email } : null,
      target: toTarget(row.target_type, row.target_id, found.get(`${row.target_type}:${row.target_id}`)),
    }));
  }
}
