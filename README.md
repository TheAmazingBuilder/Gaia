![Gaïa — Your personal knowledge workspace](public/brand/gaia-banner.png)

<h1 align="center">Gaïa</h1>

<p align="center"><strong>Your personal knowledge workspace.</strong></p>

<p align="center">
  Write, organize and connect everything you learn — notes, ideas, research
  and documentation, in one place that stays yours.
  <br />
  <a href="https://gaia-bay-beta.vercel.app">Live app</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-000000?style=flat&logo=nextdotjs&logoColor=white" alt="Next.js" />
  <img src="https://img.shields.io/badge/React-20232A?style=flat&logo=react&logoColor=61DAFB" alt="React" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=flat&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Prisma-2D3748?style=flat&logo=prisma&logoColor=white" alt="Prisma" />
  <img src="https://img.shields.io/badge/Supabase-3ECF8E?style=flat&logo=supabase&logoColor=white" alt="Supabase" />
  <img src="https://img.shields.io/badge/Vercel-000000?style=flat&logo=vercel&logoColor=white" alt="Vercel" />
  <img src="https://img.shields.io/badge/License-MIT-10B981?style=flat" alt="License: MIT" />
</p>

---

## What it is

Gaïa is a self-hostable personal knowledge workspace — a mini-Notion built
around one idea: your knowledge should stay yours. Write block-based notes,
link them into a graph, review what you learn with spaced repetition, keep
tasks and habits next to your notes, and export everything at any time.
No demo data, no lock-in: you can walk in with your existing notes and walk
out with all of them.

## Features

**Editor**

- Block editor with 20+ block types (headings, lists, todos, tables, code,
  callouts, images, drawings, embeds, math, diagrams…), slash commands,
  drag-and-drop, autosave with visible status and conflict resolution
- Version history with restore, comments and @mentions, print / PDF export,
  Markdown export
- Folders, tags, templates, favorites, trash, daily & weekly notes

**Knowledge**

- Knowledge graph (links, backlinks, explorer), canvas, collections,
  typed note properties
- Memory: spaced-repetition reviews, mastery levels, review streaks and
  heatmaps
- Full-text search with operators (`tag:`, `folder:`, `after:`, `before:`…),
  Ctrl+K command palette, search history and saved searches

**Files**

- Uploads to Supabase Storage with gallery, lightbox, PDF/Office/image
  viewers, OCR, duplicate detection and storage quotas

**Productivity**

- Tasks (list, Kanban, calendar, planner with reminders), habits with
  streaks, goals, bookmarks & reading list with RSS feeds — deliberately
  separate from the editor's checklists

**Sharing & collaboration**

- Per-note sharing (view / comment / edit), share links, public pages,
  workspaces, shared collections, notifications and activity feed
- Sharing is opt-in: Gaïa is a personal space first, and nothing forces
  collaboration on users who want to keep their knowledge private

**Import, export & integrations**

- Import Markdown, HTML, text, ZIP vaults (Obsidian, Notion), DOCX and PDF;
  export any note or your whole workspace
- REST API with API keys and an OpenAPI document, webhooks (HMAC-signed),
  web clipper
- MCP server (let a compatible assistant search and consult your
  knowledge, with your permissions) and MCP client

**Security & privacy**

- Sessions list & revocation, TOTP two-factor authentication with recovery
  codes, audit log, failed-login alerts, security headers
- Full account deletion and one-click data export — you are never a
  prisoner of the platform

**Platform & experience**

- Installable PWA with offline reading and a sync queue for offline edits
- Light / dark / system themes, accent colors, colorblind palettes,
  accessibility settings (focus ring, touch targets, dyslexia-friendly font…)
- English & French interface, mobile bottom navigation, keyboard
  shortcuts with a built-in help dialog (press `?`)

## Tech stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 + shadcn/ui ·
Prisma 6 + Supabase (PostgreSQL + Storage) · TanStack Query · next-intl

The codebase is organized as a modular monolith: each domain lives in
`src/modules/<domain>` (editor, notes, knowledge, files, productivity,
sharing, integrations, security) with its own domain logic, services,
repositories and components, on top of a small `src/shared` kernel.

## Quick start

```bash
git clone https://github.com/TheAmazingBuilder/Gaia.git
cd Gaia
npm ci
cp .env.example .env   # fill in your own values (see below)
npx prisma db push
npx prisma generate
npm run dev            # http://localhost:3000
```

Apply the Supabase access script (`prisma/rls.sql`, SQL Editor): it enables
deny-all Row Level Security on every table so the public PostgREST API
cannot read or write anything. The real isolation is the app itself, which
scopes every query to the signed-in user; the service role key stays
server-side only.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Supabase Postgres, Transaction pooler (port 6543) |
| `DIRECT_URL` | Yes | Supabase Postgres, Session pooler (port 5432) |
| `SUPABASE_URL` | Yes | Supabase project URL (file storage) |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Server-side storage access (bucket `gaia-files`) |

Never commit a real `.env` — this repo is public.

## Deployment

1. **Supabase** — create a project, copy the pooler URLs into
   `DATABASE_URL` / `DIRECT_URL`, run `npx prisma db push`, apply
   `prisma/rls.sql`, and create a private storage bucket named
   `gaia-files` (25 MB file limit).
2. **Vercel** — import the repo (Next.js preset), set the environment
   variables above, deploy. The build runs `prisma generate` before
   `next build`, so the Prisma client always matches the current schema.

## Project structure

```
prisma/            # schema, RLS + search-index SQL scripts
src/app/           # App Router pages + API routes (/api/gaia, /api/v1/gaia)
src/modules/       # domains: editor, notes, knowledge, files,
                   # productivity, sharing, integrations, security
src/shared/        # kernel: auth, database, http, ui preferences
src/components/    # app shell, providers, UI primitives
messages/          # i18n catalogs (en, fr)
tests/             # unit + integration tests (Node test runner)
e2e/               # Playwright end-to-end specs
docs/              # architecture & operations notes
```

## Tests

```bash
npm test            # unit + integration tests (integration needs DATABASE_URL)
npm run lint        # ESLint (incl. jsx-a11y rules)
npm run typecheck   # tsc --noEmit
npm run test:e2e    # Playwright (needs a production build first)
```

## License

MIT — see [LICENSE](LICENSE).
