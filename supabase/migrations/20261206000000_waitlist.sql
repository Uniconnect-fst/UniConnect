-- US27 : liste d'attente des evenements complets.
-- Un etudiant en attente est promu automatiquement des qu'une place se libere
-- (desinscription ou capacite augmentee), dans l'ordre d'arrivee.

create table event_waitlist (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  -- clock_timestamp() et non now() : l'ordre suit l'instant reel de l'insertion, pas le debut de la transaction.
  created_at timestamptz not null default clock_timestamp(),
  unique (event_id, user_id)
);
create index event_waitlist_order_idx on event_waitlist(event_id, created_at);

alter table event_waitlist enable row level security;

-- Remplit les places libres avec les premiers de la liste ; renvoie les etudiants promus.
-- A appeler quand la ligne de l'evenement est deja verrouillee (voir les fonctions ci-dessous).
create or replace function fill_event_from_waitlist(p_event_id uuid)
returns uuid[]
language plpgsql
as $$
declare
  ev events%rowtype;
  taken integer;
  next_row event_waitlist%rowtype;
  promoted uuid[] := '{}';
begin
  select * into ev from events where id = p_event_id;
  if not found or ev.status = 'annule' then return promoted; end if;
  loop
    select count(*) into taken from event_registrations where event_id = p_event_id;
    exit when taken >= ev.capacity;
    select * into next_row from event_waitlist
      where event_id = p_event_id order by created_at, id limit 1 for update;
    exit when not found;
    delete from event_waitlist where id = next_row.id;
    insert into event_registrations(event_id, user_id) values (p_event_id, next_row.user_id)
      on conflict (event_id, user_id) do nothing;
    promoted := promoted || next_row.user_id;
  end loop;
  return promoted;
end;
$$;

-- Apres une augmentation de capacite : verrouille l'evenement puis promeut.
create or replace function promote_event_waitlist(p_event_id uuid)
returns uuid[]
language plpgsql
as $$
begin
  perform 1 from events where id = p_event_id for update;
  return fill_event_from_waitlist(p_event_id);
end;
$$;

-- Desinscription : retire l'inscription et promeut le premier en attente, dans la meme transaction
-- (personne ne peut prendre la place liberee avant lui). Renvoie false si l'etudiant n'etait pas inscrit.
create or replace function unregister_from_event(p_event_id uuid, p_user_id uuid)
returns boolean
language plpgsql
as $$
declare
  removed integer;
begin
  perform 1 from events where id = p_event_id for update;
  delete from event_registrations where event_id = p_event_id and user_id = p_user_id;
  get diagnostics removed = row_count;
  if removed = 0 then return false; end if;
  perform fill_event_from_waitlist(p_event_id);
  return true;
end;
$$;

-- Entree dans la liste d'attente : seulement si l'evenement est complet, ouvert aux inscriptions
-- et que l'etudiant n'est pas deja inscrit. Une seule entree par etudiant (contrainte d'unicite).
create or replace function join_event_waitlist(p_event_id uuid, p_user_id uuid)
returns uuid
language plpgsql
as $$
declare
  ev events%rowtype;
  taken integer;
  wait_id uuid;
begin
  select * into ev from events where id = p_event_id for update;
  if not found then raise exception 'EVENT_NOT_FOUND'; end if;
  if ev.status = 'annule' then raise exception 'EVENT_CANCELLED'; end if;
  if now() > ev.registration_deadline then raise exception 'REGISTRATION_CLOSED'; end if;
  if exists (select 1 from event_registrations where event_id = p_event_id and user_id = p_user_id) then
    raise exception 'ALREADY_REGISTERED';
  end if;
  select count(*) into taken from event_registrations where event_id = p_event_id;
  if taken < ev.capacity then raise exception 'EVENT_NOT_FULL'; end if;
  insert into event_waitlist(event_id, user_id) values (p_event_id, p_user_id) returning id into wait_id;
  return wait_id;
end;
$$;

-- US12 + US27 : l'inscription directe retire aussi l'etudiant de la liste d'attente s'il y etait.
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
  delete from event_waitlist where event_id = p_event_id and user_id = p_user_id;
  return reg_id;
end;
$$;
