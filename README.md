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

Prerequis : Node >= 22.22.3 (`.nvmrc`), git. Angular CLI 22 refuse de demarrer avec une version plus ancienne de Node 22 (`node -v` pour verifier). Mise a jour sous Windows : `winget upgrade --id OpenJS.NodeJS.22`, puis rouvrir le terminal.

1. `git clone` puis `npm install`
2. Copier `.env.example` en `.env` et remplir (cles demandees a Khairouni : Supabase + Clerk dev). Les variables `SMTP_*` sont facultatives : sans elles, les e-mails de notification (US25) s'affichent dans la console de l'API.
3. Appliquer `supabase/migrations/*.sql` dans Supabase (SQL Editor) - une seule fois par projet
4. `npm run dev` : shared (watch) + API http://localhost:3000 + Angular http://localhost:4200

Données de démonstration : `npm run seed` crée des clubs, membres, annonces et événements réalistes dans Supabase (rejouable, dates relatives à la veille de la démonstration). Détails dans `docs/soutenance-v1/DEMO.md`.

Commandes : `npm run typecheck` - `npm test` - `npm run build`.

## Architecture auth

Clerk gere inscription/connexion. Le front envoie le jeton Clerk a l'API (`Authorization: Bearer`). L'API le verifie, retrouve/cree la ligne `users` (role, statut) dans Supabase et applique les permissions. Le front n'accede jamais a Supabase directement (RLS active sans politique).

## Equipe et domaines

Khairouni : comptes/roles/admin - Abidi : decouverte/adhesion - Lemjid : evenements - Ben Hadj Yahia : gestion de club/moderation. Voir `CONTRIBUTING.md`.