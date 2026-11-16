-- US21 : signalement d'une annonce, d'un événement ou d'un club.
-- US22 (traitement par un administrateur) utilisera status / handled_by / handled_at.

create type report_target_type as enum ('post', 'event', 'club');
create type report_reason as enum ('spam', 'contenu_inapproprie', 'harcelement', 'fausse_information', 'autre');
create type report_status as enum ('ouvert', 'traite', 'rejete');

create table reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references users(id) on delete cascade,
  -- Cible polymorphe (posts, events ou clubs) : son existence est vérifiée par l'API.
  target_type report_target_type not null,
  target_id uuid not null,
  reason report_reason not null,
  comment text check (comment is null or char_length(comment) <= 1000),
  status report_status not null default 'ouvert',
  handled_by uuid references users(id) on delete set null,
  handled_at timestamptz,
  created_at timestamptz not null default now(),
  -- Un même contenu ne peut être signalé qu'une fois par utilisateur.
  unique (reporter_id, target_type, target_id)
);

create index reports_status_idx on reports(status, created_at desc);
create index reports_target_idx on reports(target_type, target_id);

alter table reports enable row level security;
