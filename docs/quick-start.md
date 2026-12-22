# Masomo Quick Start

@page quick_start Masomo Quick Start

A practical, visual walkthrough for getting Masomo running and completing the first school setup. For detailed operations, role permissions, database changes, and troubleshooting, continue to the [full system guide](system-guide.md).

## What you need

- Node.js 20.9 or newer with npm
- A PostgreSQL database for this environment
- The Masomo project files

## First-time setup at a glance

![Masomo first-time setup flow](images/setup-flow.svg)

### 1. Install the project

From the project directory, install the locked dependencies:

```sh
npm ci
```

### 2. Connect PostgreSQL

Copy the environment template and edit `.env`:

```powershell
Copy-Item .env.example .env
```

On macOS or Linux, use `cp .env.example .env`. Set `DATABASE_URL` to the connection string for your PostgreSQL database. Keep `.env` private and do not commit it.

### 3. Prepare the development database

For a local development database, apply the current schema and generate the Prisma Client:

```sh
npx prisma db push
npx prisma generate
```

This repository does not currently include migration files. Use `db push` only for local development; follow the [schema-change guidance](system-guide.md#database-setup-and-schema-changes) before using a shared or production database.

### 4. Start Masomo and complete school setup

Start the app:

```sh
npm run dev
```

Open `http://localhost:3000`. If the database has not been initialized, Masomo directs you to `/setup`. Enter the school details, the first term and dates, and the first Principal account. The setup form creates the initial school, default modules, grade bands, assessment weights, active term, and Principal login. This is a one-time step for that database.

### 5. Sign in

Use the Principal email address and password created during setup. Staff accounts are required; if you need access, ask the Principal or school administrator to create the account. The screenshot below shows the sign-in form. The school name has been anonymized and no account credentials are shown.

![Anonymized Masomo sign-in screen](images/sign-in.png)

**Sign-in checklist:** use the staff email registered in Accounts, enter its password, and select the sign-in button. Do not share passwords or place them in screenshots or documentation.

## First week: recommended order

![Recommended Masomo school workflow](images/school-workflow.svg)

For example, the **Reports** area collects report cards, class ranking, fee statements, and the term summary in one place:

![Reports menu screenshot](images/reports-menu.png)

1. **Build the academic structure.** Open Settings → Academic structure and add classes, streams, and subjects.
2. **Add the people.** Create staff and accounts. Assign teachers to the classes and subjects they handle, then admit learners and assign them to classes.
3. **Set the term.** Confirm the active term and dates under Terms. Review assessment weights in Academic settings.
4. **Record attendance.** Choose the class and date in Attendance, mark each learner, and save.
5. **Publish results.** Create an exam for the correct term and assessment type, enter marks, review them, then publish the exam.
6. **Review and print reports.** Open Reports and choose report cards, class ranking, fee statements, or term summary. Published exam results are used by results reports.

## Roles in one minute

| Role | Main use |
| --- | --- |
| Principal | School setup, staff/accounts, settings, oversight, and reports |
| DOS | Academic structure, attendance, exams, timetables, and academic reports |
| Bursar | Finance, fee reports, inventory, and communication records |
| Teacher | Assigned classes and subjects, attendance, and permitted result workflows |

Menu items are limited by the user's role and the school's enabled modules. Teachers see only the classes or subjects assigned to them in relevant workflows.

## Combined report cards

1. Open **Reports** and choose **Report cards**.
2. Select the report scope (for example **All students** or **By class**).
3. Select **Combined (weighted)** in the assessment list, then press **View**.
4. Review the numeric category columns and the final weighted result. Use **Print report cards** when ready.

![Report card scope, assessment, view, and print controls](images/report-card-filters.svg)

The example below shows the layout: assessment names are column headings, and the rows contain numbers only-no letter bands or repeated `name: number` labels. Values are normalized and shown without a `/100` suffix.

![Example combined report layout with numeric assessment results](images/report-example.svg)

Here is the report page using anonymized sample names and values:

![Anonymized combined report card screen](images/combined-report.png)

The report combines published assessments in the active term. Default weights are CAT 20%, Mid-Term 20%, End-Term 60%, and Mock 0%. Change weights under Settings → Academic structure; the weights must total 100%.

## If something goes wrong

| What you see | First check |
| --- | --- |
| `DATABASE_URL` missing | Confirm `.env` is in the project root and contains the correct database URL; restart the dev server after editing it. |
| Database connection error | Confirm PostgreSQL is running, the database exists, and the host allows connections from this machine. |
| Setup appears again | Confirm the app is connected to the intended database; setup runs once per database. |
| Results are absent from reports | Confirm marks were saved and the exam is published for the active term. |
| A menu item is missing | Ask an administrator to check the account role and enabled modules. |

## Next

- [Full system guide](system-guide.md) - detailed module workflows, security and access, testing, maintenance, and troubleshooting.
- [Project README](../README.md) - development requirements and common commands.
