# Masomo

Masomo is a school management system built with Next.js, TypeScript, PostgreSQL, and Prisma ORM 7. It provides school setup, learner and staff records, attendance, exams and results, finance, timetables, reports, and operational records.

## Requirements

- Node.js 20.9 or newer and npm
- PostgreSQL 14 or newer (local or hosted)
- A PostgreSQL database created for this application

## Quick start (development)

1. Install dependencies:

   ```sh
   npm ci
   ```

2. Copy the environment template to `.env` and set `DATABASE_URL` to the PostgreSQL database you created. PowerShell:

   ```powershell
   Copy-Item .env.example .env
   ```

   The template uses the standard PostgreSQL URL form:
   `postgresql://USER:PASSWORD@HOST:5432/DATABASE?schema=public`.

3. Apply the current Prisma schema to a **development database** and generate the Prisma Client:

   ```sh
   npx prisma db push
   npx prisma generate
   ```

   The repository currently has no checked-in Prisma migration history. `db push` is a convenient local bootstrap, not the production deployment strategy. See the [database setup and migration notes](docs/system-guide.md#database-setup-and-schema-changes) before using a shared or production database.

4. Start the development server:

   ```sh
   npm run dev
   ```

5. Open `http://localhost:3000`. On an empty database, complete the one-time setup form to create the school, active term, default settings, and first Principal account.

## Common commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the local development server |
| `npm run build` | Create a production build |
| `npm start` | Serve a previously built app |
| `npm test` | Run Vitest unit/domain tests |
| `npx prisma validate` | Validate the Prisma schema |
| `npx prisma generate` | Regenerate the Prisma Client |
| `npx prisma studio` | Open Prisma Studio for local database inspection |

## Documentation

- [Visual quick start](docs/quick-start.md) — screenshot-led setup, navigation, and combined reports walkthrough.
- [System setup and user guide](docs/system-guide.md) — prerequisites, first-run setup, roles, everyday workflows, reports, and troubleshooting.
- [Doxygen configuration](Doxyfile) — generates an HTML reference from the Markdown guide when Doxygen is installed. Run `doxygen Doxyfile`; output is written under `build/docs/html/`.

## Security and operations

- Keep `.env` out of source control; it contains the database connection string.
- Use a dedicated database and least-privilege database credentials. Back up the database before schema changes or maintenance scripts.
- Do not use `prisma db push` as a production schema deployment process. Establish and commit a Prisma migration history before production deployments.
- The first-run `/setup` route is intended only for an uninitialized database. Protect any publicly reachable deployment during provisioning.
- The communication area currently records communication activity in the system; verify a delivery integration separately before relying on it to send SMS or email.

## Project map

- `src/app/` — Next.js routes and server actions
- `src/components/` — shared application and report UI
- `src/lib/` — authentication, authorization, data access, and domain logic
- `prisma/schema.prisma` — PostgreSQL data model
- `scripts/` — optional seed and maintenance scripts
