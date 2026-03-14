# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)
- **Email**: Nodemailer (SMTP, pooled connections, high throughput)

## Structure

```text
artifacts-monorepo/
├── artifacts/              # Deployable applications
│   ├── api-server/         # Express API server
│   └── bulk-email/         # React + Vite frontend (Bulk Email Sender)
├── lib/                    # Shared libraries
│   ├── api-spec/           # OpenAPI spec + Orval codegen config
│   ├── api-client-react/   # Generated React Query hooks
│   ├── api-zod/            # Generated Zod schemas from OpenAPI
│   └── db/                 # Drizzle ORM schema + DB connection
├── scripts/                # Utility scripts (single workspace package)
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── tsconfig.json
└── package.json
```

## Application: Bulk Email Sender

A high-volume bulk email sender that can process thousands of emails per minute.

### Features
- **SMTP Configuration**: Store SMTP credentials, test connection, configure concurrency (parallel connections)
- **Campaign Management**: Create, manage, and track email campaigns
- **Recipient Management**: Add recipients via email list or CSV upload/paste
- **Live Progress Tracking**: Real-time campaign progress with sent/failed counters
- **Pause/Resume**: Pause sending campaigns and resume later

### Architecture
- **Frontend**: React + Vite, dark professional UI, sidebar navigation, polling for live stats
- **Backend**: Express 5 API with Nodemailer pooled SMTP for high throughput
- **Database**: PostgreSQL with campaigns, recipients, smtp_config tables
- **Email Engine**: `artifacts/api-server/src/lib/emailEngine.ts` — pooled SMTP with configurable concurrency

### Routes
- `GET/POST /api/smtp-config` — SMTP configuration
- `DELETE /api/smtp-config` — Remove SMTP config
- `POST /api/smtp-config/test` — Test SMTP connection
- `GET/POST /api/campaigns` — List/create campaigns
- `GET/DELETE /api/campaigns/:id` — Get/delete campaign
- `POST /api/campaigns/:id/send` — Start sending
- `POST /api/campaigns/:id/pause` — Pause sending
- `POST /api/campaigns/:id/recipients` — Add recipients (JSON or CSV)

### Throughput
Sending rate depends on SMTP provider limits. The concurrency setting controls how many parallel SMTP connections are used. For 5,000 emails/min you need a provider (SendGrid, Mailgun, AWS SES, etc.) that supports high-volume sending.

## Packages

### `artifacts/api-server` (`@workspace/api-server`)

Express 5 API server.

- Entry: `src/index.ts`
- App setup: `src/app.ts`
- Routes: `src/routes/index.ts`, `health.ts`, `smtp.ts`, `campaigns.ts`
- Email Engine: `src/lib/emailEngine.ts`
- Depends on: `@workspace/db`, `@workspace/api-zod`, `nodemailer`

### `artifacts/bulk-email` (`@workspace/bulk-email`)

React + Vite frontend for the bulk email sender.

- Pages: Dashboard (campaigns list), Create Campaign, Campaign Detail, SMTP Settings
- `pnpm --filter @workspace/bulk-email run dev` — run the dev server

### `lib/db` (`@workspace/db`)

Database tables: `smtp_config`, `campaigns`, `recipients`

### `lib/api-spec` (`@workspace/api-spec`)

OpenAPI 3.1 spec for all endpoints. Run codegen: `pnpm --filter @workspace/api-spec run codegen`
