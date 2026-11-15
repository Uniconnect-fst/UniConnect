-- UniConnect : schema initial (V1). A appliquer via le SQL Editor Supabase ou `supabase db push`.
-- Tout l'acces se fait par l'API (cle service_role). RLS active SANS politique = acces direct refuse.

create extension if not exists unaccent with schema extensions;

create type user_role as enum ('etudiant', 'enseignant', 'administrateur');
create type user_status as enum ('actif', 'suspendu');
create type membership_status as enum ('en_attente', 'accepte', 'refuse');
create type membership_role as enum ('membre', 'responsable');
create type event_status as enum ('planifie', 'annule');
create type visibility as enum ('public', 'membres');

create table users (
  id uuid primary key default gen_random_uuid(),
  clerk_id text not null unique,
  email text not null unique,
  first_name text not null default '',
  last_name text not null default '',
  role user_role not null default 'etudiant',
  status user_status not null default 'actif',
  filiere text,
  niveau text,
  bio text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table clubs (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null default '',
  category text not null,
  logo_url text,
  banner_url text,
  is_official boolean not null default false,
  is_active boolean not null default true,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index clubs_category_idx on clubs(category);

create table memberships (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references clubs(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  status membership_status not null default 'en_attente',
  role membership_role not null default 'membre',
  message text,
  decided_by uuid references users(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  unique (club_id, user_id)
);

create table posts (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references clubs(id) on delete cascade,
  author_id uuid references users(id) on delete set null,
  title text not null,
  content text not null,
  image_url text,
  visibility visibility not null default 'public',
  is_hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index posts_club_idx on posts(club_id, created_at desc);

create table events (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references clubs(id) on delete cascade,
  title text not null,
  description text not null default '',
  location text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  registration_deadline timestamptz not null,
  capacity integer not null check (capacity >= 1),
  status event_status not null default 'planifie',
  visibility visibility not null default 'public',
  is_hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (registration_deadline <= starts_at)
);
create index events_starts_idx on events(starts_at);

create table event_registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (event_id, user_id)
);

alter table users enable row level security;
alter table clubs enable row level security;
alter table memberships enable row level security;
alter table posts enable row level security;
alter table events enable row level security;
alter table event_registrations enable row level security;

-- Inscription atomique : evite de depasser la capacite sous concurrence (US12).
create or replace function register_for_event(p_event_id uuid, p_user_id uuid)
returns uuid
language plpgsql
as $$
declare
  ev events%rowtype;
  taken integer;
  reg_id uuid;
begin
  select * into ev from events where id = p_event_id for update;
  if not found then raise exception 'EVENT_NOT_FOUND'; end if;
  if ev.status = 'annule' then raise exception 'EVENT_CANCELLED'; end if;
  if now() > ev.registration_deadline then raise exception 'REGISTRATION_CLOSED'; end if;
  select count(*) into taken from event_registrations where event_id = p_event_id;
  if taken >= ev.capacity then raise exception 'EVENT_FULL'; end if;
  insert into event_registrations(event_id, user_id) values (p_event_id, p_user_id) returning id into reg_id;
  return reg_id;
end;
$$;