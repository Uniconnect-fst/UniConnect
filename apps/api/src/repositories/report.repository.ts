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
import { UNIQUE_VIOLATION } from './supabase-errors.js';

const REPORT_COLUMNS = 'id,target_type,target_id,reason,comment,status,created_at';
/** US22 : l'auteur du signalement est joint par reporter_id (la table a aussi handled_by vers users). */
const QUEUE_COLUMNS = `${REPORT_COLUMNS},reporter:users!reporter_id(id,first_name,last_name,email)`;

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

interface QueueRow extends ReportRow {
  reporter: { id: string; first_name: string; last_name: string; email: string } | null;
}

type PersonRow = { id: string; first_name: string; last_name: string } | null;
interface PostTargetRow {
  id: string;
  title: string;
  club_id: string;
  is_hidden: boolean;
  club: { name: string } | null;
  author: PersonRow;
}
interface EventTargetRow {
  id: string;
  title: string;
  club_id: string;
  is_hidden: boolean;
  club: { name: string } | null;
}
interface ClubTargetRow {
  id: string;
  name: string;
  is_active: boolean;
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

/** Contenu supprimé depuis le signalement. */
const missingTarget = (type: ReportTargetType, id: string): ReportTargetSummary => ({
  type,
  id,
  title: null,
  clubId: null,
  clubName: null,
  author: null,
  isHidden: false,
});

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

  async listOpen(): Promise<ReportQueueItemDto[]> {
    const { data, error } = await this.db
      .from('reports')
      .select(QUEUE_COLUMNS)
      .eq('status', 'ouvert')
      .order('created_at', { ascending: true });
    if (error) throw error;
    return this.withTargets((data ?? []) as unknown as QueueRow[]);
  }

  async find(id: string): Promise<ReportQueueItemDto | null> {
    const { data, error } = await this.db.from('reports').select(QUEUE_COLUMNS).eq('id', id).maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const [item] = await this.withTargets([data as unknown as QueueRow]);
    return item ?? null;
  }

  async hideTarget(type: ReportTargetType, id: string): Promise<void> {
    const now = new Date().toISOString();
    // Un club « masqué » est désactivé : sa page n'est plus proposée au public.
    const change = type === 'club' ? { is_active: false, updated_at: now } : { is_hidden: true, updated_at: now };
    const { error } = await this.db.from(TARGET_TABLES[type]).update(change).eq('id', id);
    if (error) throw error;
  }

  async closeOpenFor(
    type: ReportTargetType,
    id: string,
    status: ReportStatus,
    handledBy: string,
  ): Promise<string[]> {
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
  private async withTargets(rows: QueueRow[]): Promise<ReportQueueItemDto[]> {
    const idsOf = (type: ReportTargetType) => [
      ...new Set(rows.filter((r) => r.target_type === type).map((r) => r.target_id)),
    ];
    const [posts, events, clubs] = await Promise.all([
      this.fetchTargets<PostTargetRow>(
        'posts',
        'id,title,club_id,is_hidden,club:clubs(name),author:users!author_id(id,first_name,last_name)',
        idsOf('post'),
      ),
      this.fetchTargets<EventTargetRow>('events', 'id,title,club_id,is_hidden,club:clubs(name)', idsOf('event')),
      this.fetchTargets<ClubTargetRow>('clubs', 'id,name,is_active', idsOf('club')),
    ]);

    const summaries = new Map<string, ReportTargetSummary>();
    for (const p of posts) {
      summaries.set(`post:${p.id}`, {
        type: 'post',
        id: p.id,
        title: p.title,
        clubId: p.club_id,
        clubName: p.club?.name ?? null,
        author: p.author ? { id: p.author.id, firstName: p.author.first_name, lastName: p.author.last_name } : null,
        isHidden: p.is_hidden,
      });
    }
    for (const e of events) {
      summaries.set(`event:${e.id}`, {
        type: 'event',
        id: e.id,
        title: e.title,
        clubId: e.club_id,
        clubName: e.club?.name ?? null,
        author: null,
        isHidden: e.is_hidden,
      });
    }
    for (const c of clubs) {
      summaries.set(`club:${c.id}`, {
        type: 'club',
        id: c.id,
        title: c.name,
        clubId: c.id,
        clubName: c.name,
        author: null,
        isHidden: !c.is_active,
      });
    }

    return rows.map((row) => ({
      ...toReport(row),
      reporter: row.reporter
        ? {
            id: row.reporter.id,
            firstName: row.reporter.first_name,
            lastName: row.reporter.last_name,
            email: row.reporter.email,
          }
        : null,
      target:
        summaries.get(`${row.target_type}:${row.target_id}`) ?? missingTarget(row.target_type, row.target_id),
    }));
  }

  private async fetchTargets<T>(table: string, columns: string, ids: string[]): Promise<T[]> {
    if (ids.length === 0) return [];
    const { data, error } = await this.db.from(table).select(columns).in('id', ids);
    if (error) throw error;
    return (data ?? []) as unknown as T[];
  }
}
