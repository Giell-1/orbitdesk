# OrbitDesk

OrbitDesk is an ICT command center for asset inventory and IT helpdesk
operations. It combines equipment tracking, assignment and transfer history,
preventive/corrective maintenance, ticket intake and triage, audit history,
reports and role-based access control in one workspace.

## Stack

- Next.js 16 (App Router, server actions, Turbopack)
- React 19 and TypeScript
- Prisma ORM 7 with PostgreSQL
- Tailwind CSS 4 plus the custom OrbitDesk design system
- Zod validation, bcrypt password hashing, Resend transactional email
- Vitest for unit tests

## Getting started

```bash
npm install
cp .env.example .env      # then set DATABASE_URL
npx prisma migrate deploy # apply migrations
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

The first administrator must be created from the command line:

```bash
npm run bootstrap:admin
```

New registrations are created as `PENDING` and require an administrator to
approve them and assign asset/helpdesk roles.

## Environment

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | PostgreSQL connection string |
| `NEXT_PUBLIC_APP_URL` | no | Base URL used in emails and QR labels |
| `RESEND_API_KEY` | no | Enables ticket and password-reset email |
| `TICKET_EMAIL_FROM` | no | From address for outgoing email |
| `TICKET_ATTACHMENT_DIR` | no | Attachment storage root (default `./storage/ticket-attachments`) |
| `CRON_SECRET` | no | Bearer secret for the SLA alert endpoint |
| `ATTACHMENT_SIGNING_SECRET` | production | Signs short-lived public attachment links |

Without `RESEND_API_KEY`, email is skipped. The password reset page prints a
development-only reset link when email delivery is unavailable.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm test` | Run Vitest once |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run bootstrap:admin` | Create the first administrator account |

CI (`.github/workflows/ci.yml`) runs lint, typecheck and tests on every push
and pull request.

## Features

- **Asset inventory** — registration, categories, CSV import/export, QR labels,
  lifecycle status, warranty alerts and valuation.
- **Employees & assignments** — directory, custodianship, issuance, returns and
  inter-department transfers.
- **Maintenance** — scheduled and corrective work with technicians and costs.
- **Helpdesk** — public intake without an account, triage, assignment, comments,
  SLA tracking, file attachments and CSV reports.
- **Public tracking** — requesters follow a ticket with their reference number
  and email.
- **Notifications** — in-app notification center for new tickets, assignments
  and updates, plus optional email and tab-title alerts.
- **SLA breach alerts** — a scheduled scan notifies assignees and helpdesk
  managers once when a ticket passes the configured SLA.
- **Account self-service** — change password, and reset it by email when locked
  out.
- **Administration** — approvals, role management, settings, audit history.

## SLA breach alerts

`GET /api/cron/sla-alerts` scans unresolved tickets against the SLA configured
in Settings and sends one in-app notification per breach to the assignee and
all helpdesk managers. Each ticket is claimed with `slaAlertedAt` so concurrent
runs cannot double-notify; reopening a resolved ticket clears the marker and
allows a fresh alert.

The route requires `CRON_SECRET` and returns `503` until it is set. Call it from
any scheduler at a sensible interval (every 5–15 minutes):

```bash
curl -H "Authorization: Bearer $CRON_SECRET" \
  https://orbitdesk.example.com/api/cron/sla-alerts
```

On Vercel, a `vercel.json` cron entry can call the same path; Vercel sends the
`Authorization: Bearer $CRON_SECRET` header automatically when the variable is
configured.

## Ticket attachments

Attachments are stored on the local filesystem under `TICKET_ATTACHMENT_DIR`.
Files are limited to 3 per upload and 5 MB each, with an allowlist of image,
PDF, text, CSV, ZIP, DOCX and XLSX types. Downloads are restricted to helpdesk
staff, or to the requester holding a short-lived, signed link issued by a
successful public ticket lookup. Set `ATTACHMENT_SIGNING_SECRET` in production;
without it, links are signed with a process-local secret and expire on restart.
For multi-instance deployments, point `TICKET_ATTACHMENT_DIR` at shared storage
or swap the adapter in `src/lib/ticket-attachments.ts` for object storage.
