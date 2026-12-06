import type { AgendaEventDto, EventDto, EventInput, EventStatus, Visibility } from '@uniconnect/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { EventRepository, RegistrationResult, UpcomingEventsQuery, WaitlistResult } from '../types/domain.js';
import { UNIQUE_VIOLATION } from './rows.js';

/** Le nombre d'inscrits est compté par la base (`event_registrations(count)`). */
const EVENT_COLUMNS =
  'id,club_id,title,description,location,starts_at,ends_at,registration_deadline,capacity,status,visibility,is_hidden,created_at,updated_at,registrations:event_registrations(count)';

interface EventRow {
  id: string;
  club_id: string;
  title: string;
  description: string;
  location: string;
  starts_at: string;
  ends_at: string;
  registration_deadline: string;
  capacity: number;
  status: EventStatus;
  visibility: Visibility;
  is_hidden: boolean;
  created_at: string;
  updated_at: string;
  registrations: { count: number }[] | null;
}

function toEvent(row: EventRow): EventDto {
  return {
    id: row.id,
    clubId: row.club_id,
    title: row.title,
    description: row.description,
    location: row.location,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    registrationDeadline: row.registration_deadline,
    capacity: row.capacity,
    registeredCount: row.registrations?.[0]?.count ?? 0,
    status: row.status,
    visibility: row.visibility,
    isHidden: row.is_hidden,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** US05 : le club organisateur est joint (`!inner` : permet de filtrer sur le club actif). */
const AGENDA_COLUMNS = `${EVENT_COLUMNS},clubs!inner(id,slug,name,is_active)`;
/** Code PostgREST quand la page demandée dépasse le nombre de lignes. */
const RANGE_NOT_SATISFIABLE = 'PGRST103';

/** US12 : exceptions levées par la fonction SQL `register_for_event`. */
const REGISTRATION_REFUSALS: Record<string, RegistrationResult> = {
  EVENT_NOT_FOUND: 'not_found',
  EVENT_CANCELLED: 'cancelled',
  REGISTRATION_CLOSED: 'closed',
  EVENT_FULL: 'full',
};

/** US27 : exceptions levées par la fonction SQL `join_event_waitlist`. */
const WAITLIST_REFUSALS: Record<string, WaitlistResult> = {
  EVENT_NOT_FOUND: 'not_found',
  EVENT_CANCELLED: 'cancelled',
  REGISTRATION_CLOSED: 'closed',
  EVENT_NOT_FULL: 'not_full',
  ALREADY_REGISTERED: 'registered',
};

interface AgendaRow extends EventRow {
  clubs: { id: string; slug: string; name: string };
}

function toAgendaEvent(row: AgendaRow): AgendaEventDto {
  return { ...toEvent(row), club: { id: row.clubs.id, slug: row.clubs.slug, name: row.clubs.name } };
}

/** Colonnes saisies par le responsable (les dates sont stockées en UTC par `timestamptz`). */
function toColumns(input: EventInput) {
  return {
    title: input.title,
    description: input.description,
    location: input.location,
    starts_at: input.startsAt,
    ends_at: input.endsAt,
    registration_deadline: input.registrationDeadline,
    capacity: input.capacity,
    visibility: input.visibility,
  };
}

export class SupabaseEventRepository implements EventRepository {
  constructor(private readonly db: SupabaseClient) {}

  async listByClub(clubId: string, { includeHidden = false } = {}): Promise<EventDto[]> {
    let query = this.db.from('events').select(EVENT_COLUMNS).eq('club_id', clubId);
    if (!includeHidden) query = query.eq('is_hidden', false);
    const { data, error } = await query.order('starts_at', { ascending: true });
    if (error) throw error;
    return ((data ?? []) as unknown as EventRow[]).map(toEvent);
  }

  async find(clubId: string, eventId: string, { includeHidden = false } = {}): Promise<EventDto | null> {
    let query = this.db.from('events').select(EVENT_COLUMNS).eq('id', eventId).eq('club_id', clubId);
    if (!includeHidden) query = query.eq('is_hidden', false);
    const { data, error } = await query.maybeSingle();
    if (error) throw error;
    return data ? toEvent(data as unknown as EventRow) : null;
  }

  async create(clubId: string, input: EventInput): Promise<EventDto> {
    const { data, error } = await this.db
      .from('events')
      .insert({ club_id: clubId, ...toColumns(input) })
      .select(EVENT_COLUMNS)
      .single();
    if (error) throw error;
    return toEvent(data as unknown as EventRow);
  }

  async update(clubId: string, eventId: string, input: EventInput): Promise<EventDto | 'not_found'> {
    return this.patch(clubId, eventId, toColumns(input));
  }

  async cancel(clubId: string, eventId: string): Promise<EventDto | 'not_found'> {
    return this.patch(clubId, eventId, { status: 'annule' });
  }

  async listUpcoming(q: UpcomingEventsQuery): Promise<{ events: AgendaEventDto[]; total: number }> {
    const from = (q.page - 1) * q.pageSize;
    const { data, error, count } = await this.upcoming(q, AGENDA_COLUMNS)
      .order('starts_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + q.pageSize - 1);
    if (error) {
      // Page demandée au-delà de la dernière : liste vide, mais le total reste exact.
      if (error.code !== RANGE_NOT_SATISFIABLE) throw error;
      const head = await this.upcoming(q, 'id,clubs!inner(id)', true);
      if (head.error) throw head.error;
      return { events: [], total: head.count ?? 0 };
    }
    return { events: ((data ?? []) as unknown as AgendaRow[]).map(toAgendaEvent), total: count ?? 0 };
  }

  /** Filtres de l'agenda : à venir, non masqué, club actif, visibilité autorisée, et filtres choisis (US29). */
  private upcoming(q: UpcomingEventsQuery, columns: string, head = false) {
    let query = this.db.from('events').select(columns, { count: 'exact', head }).gt('starts_at', q.after);
    if (!q.includeHidden) query = query.eq('is_hidden', false).eq('clubs.is_active', true);
    if (q.clubSlug) query = query.eq('clubs.slug', q.clubSlug);
    if (q.category) query = query.eq('clubs.category', q.category);
    if (q.from) query = query.gte('starts_at', q.from);
    if (q.before) query = query.lt('starts_at', q.before);
    if (q.memberClubIds !== 'all') {
      query =
        q.memberClubIds.length > 0
          ? query.or(`visibility.eq.public,club_id.in.(${q.memberClubIds.join(',')})`)
          : query.eq('visibility', 'public');
    }
    return query;
  }

  async findWithClub(eventId: string, { includeHidden = false } = {}): Promise<AgendaEventDto | null> {
    let query = this.db.from('events').select(AGENDA_COLUMNS).eq('id', eventId);
    if (!includeHidden) query = query.eq('is_hidden', false).eq('clubs.is_active', true);
    const { data, error } = await query.maybeSingle();
    if (error) throw error;
    return data ? toAgendaEvent(data as unknown as AgendaRow) : null;
  }

  async listRecentForClubs(clubIds: readonly string[], since: string): Promise<EventDto[]> {
    if (clubIds.length === 0) return [];
    const { data, error } = await this.db
      .from('events')
      .select(EVENT_COLUMNS)
      .in('club_id', [...clubIds])
      .eq('is_hidden', false)
      .eq('status', 'planifie')
      .gte('created_at', since)
      .gt('starts_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) throw error;
    return ((data ?? []) as unknown as EventRow[]).map(toEvent);
  }

  async findManyWithClub(eventIds: string[]): Promise<AgendaEventDto[]> {
    if (eventIds.length === 0) return [];
    const { data, error } = await this.db
      .from('events')
      .select(AGENDA_COLUMNS)
      .in('id', eventIds)
      .eq('is_hidden', false)
      .eq('clubs.is_active', true);
    if (error) throw error;
    return ((data ?? []) as unknown as AgendaRow[]).map(toAgendaEvent);
  }

  async register(eventId: string, userId: string): Promise<RegistrationResult> {
    // Fonction SQL `register_for_event` : verrouille l'événement, vérifie puis insère (voir la migration initiale).
    const { error } = await this.db.rpc('register_for_event', { p_event_id: eventId, p_user_id: userId });
    if (!error) return 'ok';
    if (error.code === UNIQUE_VIOLATION) return 'duplicate';
    const refusal = Object.entries(REGISTRATION_REFUSALS).find(([code]) => error.message?.includes(code));
    if (!refusal) throw error;
    return refusal[1];
  }

  async unregister(eventId: string, userId: string): Promise<boolean> {
    // Fonction SQL `unregister_from_event` : retire l'inscription et promeut le premier en attente (US27).
    const { data, error } = await this.db.rpc('unregister_from_event', { p_event_id: eventId, p_user_id: userId });
    if (error) throw error;
    return data === true;
  }

  async joinWaitlist(eventId: string, userId: string): Promise<WaitlistResult> {
    const { error } = await this.db.rpc('join_event_waitlist', { p_event_id: eventId, p_user_id: userId });
    if (!error) return 'ok';
    if (error.code === UNIQUE_VIOLATION) return 'duplicate';
    const refusal = Object.entries(WAITLIST_REFUSALS).find(([code]) => error.message?.includes(code));
    if (!refusal) throw error;
    return refusal[1];
  }

  async leaveWaitlist(eventId: string, userId: string): Promise<boolean> {
    const { data, error } = await this.db
      .from('event_waitlist')
      .delete()
      .eq('event_id', eventId)
      .eq('user_id', userId)
      .select('id');
    if (error) throw error;
    return (data ?? []).length > 0;
  }

  async waitlistPosition(eventId: string, userId: string): Promise<number | null> {
    const { data: mine, error } = await this.db
      .from('event_waitlist')
      .select('created_at')
      .eq('event_id', eventId)
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw error;
    if (!mine) return null;
    const { count, error: countError } = await this.db
      .from('event_waitlist')
      .select('id', { count: 'exact', head: true })
      .eq('event_id', eventId)
      .lt('created_at', (mine as { created_at: string }).created_at);
    if (countError) throw countError;
    return (count ?? 0) + 1;
  }

  async promoteWaitlist(eventId: string): Promise<void> {
    const { error } = await this.db.rpc('promote_event_waitlist', { p_event_id: eventId });
    if (error) throw error;
  }

  async isRegistered(eventId: string, userId: string): Promise<boolean> {
    const { count, error } = await this.db
      .from('event_registrations')
      .select('id', { count: 'exact', head: true })
      .eq('event_id', eventId)
      .eq('user_id', userId);
    if (error) throw error;
    return (count ?? 0) > 0;
  }

  private async patch(clubId: string, eventId: string, columns: Record<string, unknown>) {
    const { data, error } = await this.db
      .from('events')
      .update({ ...columns, updated_at: new Date().toISOString() })
      .eq('id', eventId)
      .eq('club_id', clubId)
      .select(EVENT_COLUMNS)
      .maybeSingle();
    if (error) throw error;
    return data ? toEvent(data as unknown as EventRow) : ('not_found' as const);
  }
}
