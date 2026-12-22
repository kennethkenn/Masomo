<div align="center">

# Masomo

### A modern school management system for everyday operations

[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?logo=prisma&logoColor=white)](https://www.prisma.io)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-14+-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org)

Masomo brings admissions, academic records, attendance, examinations, finance, staffing, timetables, communication activity, and reports into one role-aware application.

[Quick start](#-quick-start) · [Features](#-features) · [Documentation](#-documentation) · [Screenshots](#-screenshots) · [Development](#-development)

</div>

---

## Overview

Masomo is a full-stack Next.js application for schools that want a focused, practical administration workspace. Access is restricted by staff role, while enabled modules and assigned classes or subjects keep everyday workflows organized.

## ✨ Features

- **Student management** - admissions, class placement, learner records, and student details
- **Staff and accounts** - staff records, role-based access, password management, and account controls
- **Academic structure** - classes, streams, subjects, terms, grade bands, assessment types, and weights
- **Attendance** - class registers and date-based attendance capture
- **Exams and results** - assessment setup, mark entry, publishing, and report generation
- **Finance** - fee structures, charges, collections, refunds, removals, and statements
- **Timetables** - schedules for classes and teaching assignments
- **Reports** - report cards, class rankings, fee statements, and term summaries
- **Operations** - inventory, discipline, lesson plans, communication records, and audit trails
- **One-time setup** - initialize the school, active term, defaults, and first Principal account

## 🖼️ Screenshots

<details open>
<summary><strong>Combined report cards</strong></summary>

![Anonymized combined report card](docs/images/combined-report.png)

</details>

<details>
<summary><strong>First-time setup flow</strong></summary>

![Masomo first-time setup flow](docs/images/setup-flow.svg)

</details>

<details>
<summary><strong>School workflow</strong></summary>

![Recommended Masomo school workflow](docs/images/school-workflow.svg)

</details>

## 🚀 Quick start

### Requirements

- Node.js **20.9+**
- npm
- PostgreSQL **14+**
- An existing database or a local PostgreSQL server

### 1. Install dependencies

```sh
npm ci
```

### 2. Configure PostgreSQL

Copy the environment template:

```powershell
Copy-Item .env.example .env
```

On macOS or Linux:

```sh
cp .env.example .env
```

Set `DATABASE_URL` in `.env` using the PostgreSQL URL format:

```env
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DATABASE?schema=public"
```

> Keep `.env` private and never commit database credentials.

### 3. Prepare a development database

```sh
npx prisma db push
npx prisma generate
```

The repository does not currently contain Prisma migration history. `db push` is intended for local development and convenience, not production deployments. See the [database setup and migration guidance](docs/system-guide.md#database-setup-and-schema-changes).

### 4. Start Masomo

```sh
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). An empty database will open the one-time setup route to create the school, active term, default settings, and first Principal account.

## 🧰 Tech stack

| Area | Technology |
| --- | --- |
| Framework | Next.js 16, React 19 |
| Language | TypeScript 5 |
| Database | PostgreSQL |
| ORM | Prisma ORM 7 |
| Authentication | Server-side sessions and bcrypt password hashing |
| Styling | Bootstrap, Bootswatch, Tailwind CSS, and application CSS |
| Icons | Lucide React |
| Validation | Zod |
| Testing | Vitest |

## 📚 Documentation

- [Visual quick start](docs/quick-start.md) - setup, navigation, and report walkthrough
- [System setup and user guide](docs/system-guide.md) - roles, workflows, reports, operations, and troubleshooting
- [Doxygen configuration](Doxyfile) - generate HTML documentation with `doxygen Doxyfile`

## 🛠️ Development

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the local development server |
| `npm run build` | Create a production build |
| `npm start` | Serve a previously built app |
| `npm test` | Run Vitest unit and domain tests |
| `npm run theme:sync` | Synchronize theme assets |
| `npm run mock:seed` | Seed mock data |
| `npm run ledger:backfill` | Backfill ledger records |
| `npx prisma validate` | Validate `prisma/schema.prisma` |
| `npx prisma generate` | Regenerate the Prisma Client |
| `npx prisma studio` | Inspect the database with Prisma Studio |

## 🗂️ Project structure

```text
src/app/          Next.js routes, layouts, and server actions
src/components/   Shared application and report components
src/lib/          Authentication, authorization, data access, and domain logic
prisma/schema.prisma
                  PostgreSQL data model
scripts/          Seed and maintenance utilities
docs/             Visual and system documentation
```

## 🔐 Security and operations

- Use dedicated PostgreSQL credentials with the minimum required privileges.
- Back up the database before schema changes or maintenance scripts.
- The `/setup` route is intended only for an uninitialized database. Protect public deployments during initial provisioning.
- Communication workflows currently record activity; verify a delivery integration before relying on the application to send SMS or email.
- Establish and commit a Prisma migration history before using the app in production.
