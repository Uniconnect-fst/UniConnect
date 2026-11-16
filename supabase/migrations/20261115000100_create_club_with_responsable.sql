-- US17 : creation atomique d'un club + designation de son responsable.
-- Une violation d'unicite du slug remonte avec le code SQL 23505 (l'API retente avec un suffixe).
create or replace function create_club_with_responsable(
  p_name text,
  p_slug text,
  p_description text,
  p_category text,
  p_is_official boolean,
  p_created_by uuid,
  p_responsable_id uuid
) returns clubs
language plpgsql
as $$
declare
  c clubs;
begin
  insert into clubs(name, slug, description, category, is_official, created_by)
  values (p_name, p_slug, p_description, p_category, p_is_official, p_created_by)
  returning * into c;

  insert into memberships(club_id, user_id, status, role, decided_by, decided_at)
  values (c.id, p_responsable_id, 'accepte', 'responsable', p_created_by, now());

  return c;
end;
$$;