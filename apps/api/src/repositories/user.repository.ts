import type { AdminUserDto, CurrentUser, ProfileDto, ProfileInput, StudentSummary, UserRole, UserStatus } from '@uniconnect/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Identity, UserRepository } from '../types/domain.js';
import { UNIQUE_VIOLATION } from './rows.js';

interface UserRow {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  role: CurrentUser['role'];
  status: CurrentUser['status'];
  avatar_url?: string | null;
}

const USER_COLUMNS = 'id,email,first_name,last_name,role,status,avatar_url';
const ADMIN_COLUMNS = 'id,email,first_name,last_name,role,status,created_at';

interface AdminRow extends UserRow {
  created_at: string;
}

const toAdminUser = (r: AdminRow): AdminUserDto => ({
  id: r.id,
  email: r.email,
  firstName: r.first_name,
  lastName: r.last_name,
  role: r.role,
  status: r.status,
  createdAt: r.created_at,
});

export class SupabaseUserRepository implements UserRepository {
  constructor(private readonly db: SupabaseClient) {}

  private async toUser(row: UserRow): Promise<CurrentUser> {
    const { data, error } = await this.db
      .from('memberships')
      // US22 : un club désactivé par l'administration ne compte plus parmi les clubs gérés.
      .select('club_id,club:clubs!inner(is_active)')
      .eq('user_id', row.id)
      .eq('role', 'responsable')
      .eq('status', 'accepte')
      .eq('club.is_active', true);
    if (error) throw error;
    return {
      id: row.id,
      email: row.email,
      firstName: row.first_name,
      lastName: row.last_name,
      role: row.role,
      status: row.status,
      managedClubIds: (data ?? []).map((m) => m.club_id as string),
      avatarUrl: row.avatar_url ?? null,
    };
  }

  async findByClerkId(clerkId: string) {
    const { data, error } = await this.db.from('users').select(USER_COLUMNS).eq('clerk_id', clerkId).maybeSingle();
    if (error) throw error;
    return data ? this.toUser(data as UserRow) : null;
  }

  async findById(id: string) {
    const { data, error } = await this.db.from('users').select(USER_COLUMNS).eq('id', id).maybeSingle();
    if (error) throw error;
    return data ? this.toUser(data as UserRow) : null;
  }

  async create(identity: Identity, role: UserRole) {
    const { data, error } = await this.db
      .from('users')
      .insert({
        clerk_id: identity.clerkId,
        email: identity.email,
        first_name: identity.firstName,
        last_name: identity.lastName,
        role,
      })
      .select(USER_COLUMNS)
      .single();
    if (error) {
      // Deux premieres requetes simultanees : la seconde relit la ligne creee par la premiere.
      if (error.code === UNIQUE_VIOLATION) {
        const existing = await this.findByClerkId(identity.clerkId);
        if (existing) return existing;
      }
      throw error;
    }
    return this.toUser(data as UserRow);
  }

  async searchStudents(query: string): Promise<StudentSummary[]> {
    // Retire les caracteres qui ont un sens dans la syntaxe de filtre PostgREST.
    const term = query.replace(/[%,()*\\:."']/g, ' ').trim();
    let request = this.db
      .from('users')
      .select('id,email,first_name,last_name')
      .eq('role', 'etudiant')
      .eq('status', 'actif')
      .order('last_name')
      .limit(20);
    if (term) {
      request = request.or(`first_name.ilike.%${term}%,last_name.ilike.%${term}%,email.ilike.%${term}%`);
    }
    const { data, error } = await request;
    if (error) throw error;
    return (data ?? []).map((r) => ({ id: r.id, email: r.email, firstName: r.first_name, lastName: r.last_name }));
  }

  async setStatus(id: string, status: UserStatus): Promise<void> {
    const { error } = await this.db
      .from('users')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) throw error;
  }

  async list(query: string): Promise<AdminUserDto[]> {
    // Retire les caractères qui ont un sens dans la syntaxe de filtre PostgREST.
    const term = query.replace(/[%,()*\\:."']/g, ' ').trim();
    let request = this.db.from('users').select(ADMIN_COLUMNS).order('last_name').order('first_name').limit(200);
    if (term) {
      request = request.or(`first_name.ilike.%${term}%,last_name.ilike.%${term}%,email.ilike.%${term}%`);
    }
    const { data, error } = await request;
    if (error) throw error;
    return ((data ?? []) as AdminRow[]).map(toAdminUser);
  }

  async findAdmin(id: string): Promise<AdminUserDto | null> {
    const { data, error } = await this.db.from('users').select(ADMIN_COLUMNS).eq('id', id).maybeSingle();
    if (error) throw error;
    return data ? toAdminUser(data as AdminRow) : null;
  }

  async setRole(id: string, role: UserRole): Promise<void> {
    const { error } = await this.db
      .from('users')
      .update({ role, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) throw error;
  }

  async clerkIdOf(id: string): Promise<string | null> {
    const { data, error } = await this.db.from('users').select('clerk_id').eq('id', id).maybeSingle();
    if (error) throw error;
    return (data as { clerk_id: string } | null)?.clerk_id ?? null;
  }

  async findProfile(id: string): Promise<ProfileDto | null> {
    const { data, error } = await this.db.from('users').select('filiere,niveau,bio,avatar_url').eq('id', id).maybeSingle();
    if (error) throw error;
    return data ? { filiere: data.filiere, niveau: data.niveau, bio: data.bio, avatarUrl: data.avatar_url } : null;
  }

  async updateProfile(id: string, { filiere, niveau, bio, avatarUrl }: ProfileInput): Promise<void> {
    const { error } = await this.db
      .from('users')
      .update({ filiere, niveau, bio, avatar_url: avatarUrl, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) throw error;
  }
}
