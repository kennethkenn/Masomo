# Masomo System Guide

@page system_guide Masomo System Guide

This guide covers local setup and routine use of the Masomo school management system. Masomo is a Next.js web application backed by PostgreSQL and Prisma ORM 7. The codebase and data model are described in [the project README](../README.md), [package.json](../package.json), and [the Prisma schema](../prisma/schema.prisma).

For a shorter, screenshot-led walkthrough, start with the [visual quick start](quick-start.md), including the report-card screenshots.

@section guide_contents Contents

- @ref requirements
- @ref database_setup
- @ref first_run
- @ref access_roles
- @ref daily_workflows
- @ref reports_and_weights
- @ref maintenance
- @ref troubleshooting

@anchor requirements

## Requirements

### Software

- Node.js 20.9 or newer and npm
- PostgreSQL 14 or newer
- Git (recommended for source control)

### Database and network

Create a PostgreSQL database for Masomo before starting the application. The app server must be able to connect to it. Do not expose the database directly to the public internet; use a private network or a provider's secure connection options where available.

@anchor database_setup

## Database setup and schema changes

### Configure the application

1. Install the project dependencies from the lockfile with `npm ci`.
2. Copy `.env.example` to `.env`.
3. Set `DATABASE_URL` to the PostgreSQL connection string for the database, for example `postgresql://USER:PASSWORD@HOST:5432/DATABASE?schema=public`.
4. Keep `.env` private and do not commit it.

PowerShell copy command: `Copy-Item .env.example .env`. On macOS/Linux: `cp .env.example .env`.

The Prisma CLI reads the same `DATABASE_URL` through [prisma.config.ts](../prisma.config.ts). The server-side Prisma client also requires it; see [src/lib/db.ts](../src/lib/db.ts).

### Initial local database bootstrap

This repository currently contains a Prisma schema but no checked-in `prisma/migrations` directory. For a disposable/local development database, apply the schema directly and generate the client:

```sh
npx prisma db push
npx prisma generate
```

`db push` synchronizes the schema without creating migration files. Review any warning before accepting a schema change, and never point this shortcut at a database containing data you cannot afford to lose.

### Team and production schema changes

Use Prisma Migrate for durable, reviewed schema history. In a clean development environment, create the initial migration with `npx prisma migrate dev --name init`, review the generated SQL under `prisma/migrations`, and commit it with the code. Subsequent development schema changes should use `npx prisma migrate dev --name descriptive_change`. Apply committed migrations to a production database with `npx prisma migrate deploy` as part of a controlled release.

Do not mix `db push`-created databases with a new migration history without planning a baseline; migration deployment expects the database and migration history to agree. Take a verified backup before production schema changes. The repository does not currently include migration files, a database backup routine, or an automated deployment pipeline.

### Generate and validate the Prisma client

The Prisma client is generated into `src/generated/prisma` by the generator configuration in [prisma/schema.prisma](../prisma/schema.prisma). After schema changes, run:

```sh
npx prisma validate
npx prisma generate
```

@anchor first_run

## First-run setup

1. Start the app using `npm run dev` and visit `http://localhost:3000`.
2. On an uninitialized database, the app routes to `/setup`.
3. Enter the school identity and contact details, school brand colour, first term dates, and Principal account details.
4. Submit the form. It creates the school, first active term, default modules, grade bands, default assessment weights, Principal staff record, and Principal login, then signs in the new account.
5. Save the Principal credentials securely. Sign out and back in at `/login` to verify access.

Setup is one-time and refuses to create another school after setup is complete. A new environment must be provisioned from a fresh database; there is no multi-school onboarding interface in the current app.

Passwords must be at least 10 characters and contain a letter, a number, and a symbol. Passwords are stored as bcrypt hashes. Login sessions expire after seven days; five failed login attempts trigger a temporary 15-minute lockout.

@anchor access_roles

## Accounts, roles, and access

The application uses four built-in roles. The sidebar only shows modules permitted to the signed-in role and enabled for the school; server-side guards enforce access to protected operations.

| Role | Typical responsibility |
| --- | --- |
| Principal | School-wide oversight, settings, staff/accounts, academics, finance, and reports |
| DOS | Academic structure, attendance, exams, timetables, results, and academic reports |
| Bursar | Finance, fee reports, inventory, and communication records |
| Teacher | Assigned-class and assigned-subject teaching workflows and scoped results |

Create staff records and accounts from the Staff and Accounts sections. Assign the role and, for teachers, the relevant class and subject allocations. Use a separate account per staff member; suspend or revoke access when an account should no longer be used. The role and scope definitions are maintained in [src/lib/rbac.ts](../src/lib/rbac.ts).

@anchor daily_workflows

## Everyday workflows

### 1. Configure the school structure

Use Settings → Academic structure to create classes, streams, and subjects. Add staff records and user accounts, then set teacher allocations. Add learners from Students and place each active learner in the appropriate class. Configure term dates under Terms; only one term should be active at a time.

### 2. Record attendance

Open Attendance, choose the class and date, mark each active learner's attendance status, and save. Teachers can work only within the classes assigned to them. Review entries promptly; attendance is stored by learner and date.

### 3. Run examinations and enter results

1. Open Exams and create an exam for the correct term, assessment type, and maximum marks.
2. Open the exam for result entry. Enter learner marks against the correct class and subject.
3. Review the entries, then lock and publish results when they are ready. Published exams are used by results reports.
4. Correct mistakes through the permitted exam workflow; do not assume an unpublished or draft exam will appear in reports.

The exam lifecycle and allowed status transitions are defined in [src/lib/domain/defaults.ts](../src/lib/domain/defaults.ts). Teachers are restricted to their allocated class/subject combinations for mark entry.

### 4. Manage fees and payments

Use Finance to maintain fee structures, bill learners, record payments, and review balances. Use learner fee statements for an account-level view. Record refunds or charge reversals using the dedicated actions so the ledger retains an audit trail; do not edit historical payment records directly in the database.

### 5. Use operational modules

- **Timetable:** generate and review class schedules after the school structure and staff allocations are ready.
- **Discipline:** record learner incidents and follow-up actions.
- **Lesson plans:** create and review teaching plans.
- **Inventory:** record and maintain school inventory items.
- **Communication:** keep a record of messages, channel, recipients, and status. The current implementation stores communication records; it does not demonstrate an external SMS/email delivery provider.
- **Audit log:** review recorded administrative and financial actions where your role permits.

@anchor reports_and_weights

## Reports and assessment weights

Open Reports to access report cards, class rankings, fee statements, and term summaries. Select the intended term, class, subject, and published exam where the report provides filters. Use the print controls for printable report documents.

### Combined (weighted) report cards

The combined report-card option summarizes published assessments in the active term using the school's configured assessment weights. The initial weights are CAT 20%, Mid-Term 20%, End-Term 60%, and Mock 0%. A Principal can review or change assessment weights in academic settings.

For each learner and subject, marks are converted to percentages of that exam's maximum marks. Marks in the same assessment category are averaged; category averages are then combined using the configured weights. Only categories with valid, non-zero-weight marks contribute, and the contributing weights are renormalized so an absent or not-yet-entered category does not count as zero. The combined card displays each involved weighted assessment category and the final weighted result as numeric values without a `/100` suffix; these values are also used for the overall mean and ranking.

A single-exam report uses that exam's result; the combined option is the term-wide weighted view. Reports use published exam results, not draft or open exams. Confirm the school's weighting policy and grade bands before publishing report cards.

@anchor maintenance

## Testing, seed data, and maintenance

### Tests and builds

- `npm test` runs the Vitest unit/domain test suite.
- `npm run build` creates the Next.js production build.
- `npm start` serves a previously built production app.

Tests currently cover domain rules and calculations; this repository does not include an end-to-end browser test suite.

### Optional sample data

`scripts/seed-mock.mjs` inserts repeatable mock data into an already initialized school. It requires a working `DATABASE_URL`; inspect the script before use and do not run it against production data. Start the app with `npm run mock:seed` only if you intend to populate that database with demo records.

### Ledger backfill

`scripts/backfill-ledger.mjs` is a maintenance operation for backfilling ledger entries for existing charges and payments. It is not part of routine startup. Back up the database and review the script before running `npm run ledger:backfill`.

### Backups and access hygiene

Use your PostgreSQL provider's supported backup and restore process and periodically verify that a backup can be restored. Keep production credentials outside source control, restrict access to the database, and avoid using real learner information in development or demo environments.

@anchor troubleshooting

## Troubleshooting

| Symptom | Checks |
| --- | --- |
| App reports `DATABASE_URL` is missing | Confirm `.env` exists at the project root and contains a valid `DATABASE_URL`; restart the dev server after changing it. |
| Database connection fails | Confirm PostgreSQL is running/reachable, the database exists, credentials are correct, and network/firewall rules permit the app server to connect. |
| Prisma client or schema error | Run `npx prisma validate` and `npx prisma generate`; confirm generated code is current after a schema change. |
| Browser redirects to setup | The connected database has no completed school setup. Ensure the app is pointed at the intended database before submitting setup. |
| Login is locked after failed attempts | Wait for the 15-minute lockout to expire, then verify the account email and password. |
| A module is missing from navigation | Confirm the user's role has permission and the module is enabled under Settings → Modules. |
| Results are missing from reports | Check that the exam belongs to the intended term and is published, and that learner marks have been saved. |

@anchor references

## Reference files

- [Project overview and quick start](../README.md)
- [Package commands and dependencies](../package.json)
- [Prisma schema](../prisma/schema.prisma)
- [Prisma CLI configuration](../prisma.config.ts)
- [Role capabilities and teacher scoping](../src/lib/rbac.ts)
- [Default grade bands, modules, and exam states](../src/lib/domain/defaults.ts)
