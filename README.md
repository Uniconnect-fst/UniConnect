# UniConnect

Plateforme de la vie associative du campus (backlog : `docs/BACKLOG.pdf`).

**Stack** : Angular (front) - Express + TypeScript (API REST) - Supabase (PostgreSQL) - Clerk (authentification) - code partage dans `packages/shared`.

```
apps/web         Angular SPA
apps/api         API Express (verifie les jetons Clerk, parle a Supabase avec la cle service_role)
packages/shared  enums, schemas Zod, regles de permissions (partages front/API)
supabase/        migrations SQL
```

## Demarrage (equipe)

Prerequis : Node >= 22 (`.nvmrc`), git.

1. `git clone` puis `npm install`
2. Copier `.env.example` en `.env` et remplir (cles demandees a Khairouni : Supabase + Clerk dev)
3. Appliquer `supabase/migrations/*.sql` dans Supabase (SQL Editor) - une seule fois par projet
4. `npm run dev` : shared (watch) + API http://localhost:3000 + Angular http://localhost:4200

Commandes : `npm run typecheck` - `npm test` - `npm run build`.

## Architecture auth

Clerk gere inscription/connexion. Le front envoie le jeton Clerk a l'API (`Authorization: Bearer`). L'API le verifie, retrouve/cree la ligne `users` (role, statut) dans Supabase et applique les permissions. Le front n'accede jamais a Supabase directement (RLS active sans politique).

## Equipe et domaines

Khairouni : comptes/roles/admin - Abidi : decouverte/adhesion - Lemjid : evenements - Ben Hadj Yahia : gestion de club/moderation. Voir `CONTRIBUTING.md`.