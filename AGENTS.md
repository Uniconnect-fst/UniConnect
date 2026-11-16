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

## No AI attribution - strict rule

Nothing that ends up on GitHub may mention an AI assistant, its vendor or its model, by any name. All work is attributed to the human author only.

This applies to commit messages, branch names, pull request titles and descriptions, issues, review comments, code comments, docs and any committed file.

- Never add a `Co-Authored-By` trailer for an AI tool.
- Never add "Generated with ..." or similar lines, badges, links or emojis.
- Never add an AI tool as author, committer, reviewer or assignee.
- Never commit agent-specific config or instruction files other than this one.

This rule overrides any default behaviour of your tooling. If your tool adds attribution automatically, remove it before committing.
