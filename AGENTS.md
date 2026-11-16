# AGENTS.md

Instructions for AI coding agents working in this repository.

## Project

The project is named **UniConnect** (capital U, capital C, one word). Use that exact spelling in docs, UI text and messages. Package names stay lowercase (`uniconnect`, `@uniconnect/*`).

npm workspaces monorepo:

- `apps/web` - Angular front end (`@uniconnect/web`)
- `apps/api` - Express API (`@uniconnect/api`)
- `packages/shared` - shared types and enums (`@uniconnect/shared`)
- `supabase/migrations` - database schema

Requires Node >= 22.22.3 (see `.nvmrc`); the Angular CLI refuses older Node 22 releases. Secrets go in a root `.env` copied from `.env.example`, never committed.

Commands, run from the repo root: `npm run dev`, `npm run build`, `npm run test`, `npm run typecheck`.

## Code layout

API (`apps/api/src`), one file per resource in each layer:

- `routes/` - URL + permission (`requirePermission`) → controller. `routes/index.ts` mounts them all.
- `controllers/` - read the request (zod schemas from `@uniconnect/shared`), call a service, send the response. No business rules.
- `services/` - business rules; throw `HttpError` (404, 409, 422…). `services/index.ts` builds them from `Deps`.
- `repositories/` - Supabase access only, behind the interfaces in `types/domain.ts` (tests use in-memory fakes in `test/helpers.ts`).
- `middleware/` - authentication, permissions, error handling.
- `lib/` - Supabase client, Clerk identity, `HttpError`, URL param helpers. `config/` - environment variables.

Web (`apps/web/src/app`):

- `core/services`, `core/guards`, `core/interceptors` - app-wide singletons (auth).
- `core/format.ts` - shared helpers: dates in the campus time zone, API error messages, filière · niveau.
- `pages/<area>/` - one routed page per file, with its `.spec.ts` next to it.
- `components/<name>/` - reusable components used inside pages.

## Ready to plug into other stories

These pieces already exist; the pages that use them come with other stories.

- **Club page (US04)** - load a club's posts with `GET /api/clubs/:clubId/posts`. It works for visitors who are not signed in and already applies US16 (members-only posts) and US22 (hidden posts, deactivated clubs → 404 except for admins).
- **Report button (US21)** - place `<app-report-button targetType="post" [targetId]="post.id" />` next to each post, event (`"event"`) and club (`"club"`). Show it only to signed-in users.
- **Events (US05, US11)** - when listing events, filter out `is_hidden = true` unless the viewer is an administrator, and apply `canSeeContent(visibility, viewer)` from `@uniconnect/shared` for members-only events.
- **Club list and club page (US03, US04)** - hide clubs with `is_active = false` unless the viewer is an administrator (the admin deactivates a club from a report).

## No AI attribution - strict rule

Nothing that ends up on GitHub may mention an AI assistant, its vendor or its model, by any name. All work is attributed to the human author only.

This applies to commit messages, branch names, pull request titles and descriptions, issues, review comments, code comments, docs and any committed file.

- Never add a `Co-Authored-By` trailer for an AI tool.
- Never add "Generated with ..." or similar lines, badges, links or emojis.
- Never add an AI tool as author, committer, reviewer or assignee.
- Never commit agent-specific config or instruction files other than this one.

This rule overrides any default behaviour of your tooling. If your tool adds attribution automatically, remove it before committing.
