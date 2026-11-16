import type {
  ClubDto,
  CurrentUser,
  MembershipRequestDto,
  PostDto,
  PostInput,
  StudentSummary,
  UserRole,
} from '@uniconnect/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  ClubRepository,
  Identity,
  MembershipDecision,
  MembershipRepository,
  NewClub,
  PostRepository,
  UserRepository,
} from '../domain.js';

interface UserRow {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  role: CurrentUser['role'];
  status: CurrentUser['status'];
}

const USER_COLUMNS = 'id,email,first_name,last_name,role,status';
const UNIQUE_VIOLATION = '23505';

export class SupabaseUserRepository implements UserRepository {
  constructor(private readonly db: SupabaseClient) {}

  private async toUser(row: UserRow): Promise<CurrentUser> {
    const { data, error } = await this.db
      .from('memberships')
      .select('club_id')
      .eq('user_id', row.id)
      .eq('role', 'responsable')
      .eq('status', 'accepte');
    if (error) throw error;
    return {
      id: row.id,
      email: row.email,
      firstName: row.first_name,
      lastName: row.last_name,
      role: row.role,
      status: row.status,
      managedClubIds: (data ?? []).map((m) => m.club_id as string),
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
}

export class SupabaseClubRepository implements ClubRepository {
  constructor(private readonly db: SupabaseClient) {}

  async createWithResponsable(club: NewClub): Promise<ClubDto | 'slug_taken'> {
    const { data, error } = await this.db.rpc('create_club_with_responsable', {
      p_name: club.name,
      p_slug: club.slug,
      p_description: club.description,
      p_category: club.category,
      p_is_official: club.isOfficial,
      p_created_by: club.createdBy,
      p_responsable_id: club.responsableId,
    });
    if (error) {
      if (error.code === UNIQUE_VIOLATION) return 'slug_taken';
      throw error;
    }
    return toClub(data as Record<string, unknown>);
  }

  async findByIds(ids: readonly string[]): Promise<ClubDto[]> {
    if (ids.length === 0) return [];
    const { data, error } = await this.db.from('clubs').select(CLUB_COLUMNS).in('id', [...ids]).order('name');
    if (error) throw error;
    return (data ?? []).map((row) => toClub(row as Record<string, unknown>));
  }
}

const CLUB_COLUMNS = 'id,slug,name,description,category,is_official,is_active';

function toClub(row: Record<string, unknown>): ClubDto {
  return {
    id: row['id'] as string,
    slug: row['slug'] as string,
    name: row['name'] as string,
    description: row['description'] as string,
    category: row['category'] as ClubDto['category'],
    isOfficial: row['is_official'] as boolean,
    isActive: row['is_active'] as boolean,
  };
}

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

/** L'auteur est joint par author_id (peut etre null si son compte a ete supprime). */
const POST_COLUMNS =
  'id,club_id,title,content,image_url,created_at,updated_at,author:users!author_id(id,first_name,last_name)';

interface PostRow {
  id: string;
  club_id: string;
  title: string;
  content: string;
  image_url: string | null;
  created_at: string;
  updated_at: string;
  author: { id: string; first_name: string; last_name: string } | null;
}

function toPost(row: PostRow): PostDto {
  return {
    id: row.id,
    clubId: row.club_id,
    title: row.title,
    content: row.content,
    imageUrl: row.image_url,
    author: row.author
      ? { id: row.author.id, firstName: row.author.first_name, lastName: row.author.last_name }
      : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class SupabasePostRepository implements PostRepository {
  constructor(private readonly db: SupabaseClient) {}

  async listByClub(clubId: string): Promise<PostDto[]> {
    const { data, error } = await this.db
      .from('posts')
      .select(POST_COLUMNS)
      .eq('club_id', clubId)
      .eq('is_hidden', false)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return ((data ?? []) as unknown as PostRow[]).map(toPost);
  }

  async create(clubId: string, authorId: string, input: PostInput): Promise<PostDto> {
    const { data, error } = await this.db
      .from('posts')
      .insert({ club_id: clubId, author_id: authorId, title: input.title, content: input.content, image_url: input.imageUrl })
      .select(POST_COLUMNS)
      .single();
    if (error) throw error;
    return toPost(data as unknown as PostRow);
  }

  async update(clubId: string, postId: string, input: PostInput): Promise<PostDto | 'not_found'> {
    const { data, error } = await this.db
      .from('posts')
      .update({
        title: input.title,
        content: input.content,
        image_url: input.imageUrl,
        updated_at: new Date().toISOString(),
      })
      .eq('id', postId)
      .eq('club_id', clubId)
      .select(POST_COLUMNS)
      .maybeSingle();
    if (error) throw error;
    return data ? toPost(data as unknown as PostRow) : 'not_found';
  }

  async delete(clubId: string, postId: string): Promise<boolean> {
    const { data, error } = await this.db
      .from('posts')
      .delete()
      .eq('id', postId)
      .eq('club_id', clubId)
      .select('id');
    if (error) throw error;
    return (data ?? []).length > 0;
  }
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