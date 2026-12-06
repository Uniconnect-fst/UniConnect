-- US15 : stockage des logos et bannières des clubs.
-- Lecture publique ; l'écriture passe uniquement par l'API (clé service_role), donc aucune politique RLS.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('club-images', 'club-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
