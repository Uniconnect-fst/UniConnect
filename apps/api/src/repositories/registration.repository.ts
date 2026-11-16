import type { EventRegistrationDto } from '@uniconnect/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { RegistrationRepository } from '../types/domain.js';

interface RegistrationRow {
  id: string;
  created_at: string;
  student: { id: string; email: string; first_name: string; last_name: string };
}

/** Nom puis prénom, dans l'ordre alphabétique français. */
export const compareRegistrations = (a: EventRegistrationDto, b: EventRegistrationDto): number =>
  a.student.lastName.localeCompare(b.student.lastName, 'fr') ||
  a.student.firstName.localeCompare(b.student.firstName, 'fr');

export class SupabaseRegistrationRepository implements RegistrationRepository {
  constructor(private readonly db: SupabaseClient) {}

  async listByEvent(eventId: string): Promise<EventRegistrationDto[]> {
    const { data, error } = await this.db
      .from('event_registrations')
      .select('id,created_at,student:users!user_id(id,email,first_name,last_name)')
      .eq('event_id', eventId);
    if (error) throw error;
    return ((data ?? []) as unknown as RegistrationRow[])
      .map((row) => ({
        id: row.id,
        registeredAt: row.created_at,
        student: {
          id: row.student.id,
          email: row.student.email,
          firstName: row.student.first_name,
          lastName: row.student.last_name,
        },
      }))
      .sort(compareRegistrations);
  }
}
