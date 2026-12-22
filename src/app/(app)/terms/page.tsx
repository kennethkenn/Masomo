import Link from "next/link";
import { CalendarRange, ChevronRight, Plus } from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/domain/format";
import {
  Alert,
  Badge,
  Card,
  EmptyState,
  PageHeader,
  buttonStyles,
} from "@/components/ui";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const STATUS_COPY = {
  ACTIVE: { label: "Active", tone: "success" as const },
  UPCOMING: { label: "Upcoming", tone: "info" as const },
  CLOSED: { label: "Closed", tone: "neutral" as const },
};

function noticeFor(params: Record<string, string | string[] | undefined>) {
  const value = (key: string) => {
    const entry = params[key];
    return Array.isArray(entry) ? entry[0] : entry;
  };

  if (value("error")) return { tone: "danger" as const, message: value("error")! };
  if (value("created")) return { tone: "success" as const, message: "Term created." };
  if (value("updated")) return { tone: "success" as const, message: "Term updated." };
  if (value("activated")) return { tone: "success" as const, message: "Current term updated." };
  if (value("closed")) return { tone: "success" as const, message: "Term closed." };
  if (value("deleted")) return { tone: "success" as const, message: "Term deleted." };
  return null;
}

export default async function TermsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireCapability("terms.manage");
  const school = await requireSchool();
  const params = await searchParams;
  const notice = noticeFor(params);

  const terms = await db.term.findMany({
    where: { schoolId: school.id },
    orderBy: [{ year: "desc" }, { opens: "asc" }],
    include: {
      _count: { select: { exams: true, charges: true, timetables: true } },
    },
  });

  const active = terms.find((term) => term.isActive) ?? null;

  return (
    <>
      <PageHeader
        title="Terms"
        actions={
          <Link href="/terms/new" className={buttonStyles("primary")}>
            <Plus className="size-3.5" /> Add term
          </Link>
        }
      />

      {notice ? (
        <div className="mb-4">
          <Alert tone={notice.tone}>{notice.message}</Alert>
        </div>
      ) : null}

      {!active && terms.length > 0 ? (
        <div className="mb-4">
          <Alert tone="warning">
            No current term is selected. Open a term below to mark it as active.
          </Alert>
        </div>
      ) : null}

      {terms.length ? (
        <Card className="overflow-hidden">
          <div className="divide-y divide-line">
            {terms.map((term) => {
              const status = STATUS_COPY[term.status];
              return (
                <Link
                  key={term.id}
                  href={`/terms/${term.id}`}
                  className="group flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-canvas/60 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-ink">
                        {term.label} · {term.year}
                      </p>
                      {term.isActive ? <Badge tone="brand">Current</Badge> : null}
                      <Badge tone={status.tone}>{status.label}</Badge>
                    </div>
                    <p className="mt-0.5 tabular text-xs text-muted">
                      {formatDate(term.opens)} – {formatDate(term.closes)}
                      {term.nextTermStarts ? ` · Next term ${formatDate(term.nextTermStarts)}` : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-4 text-xs text-muted sm:justify-end">
                    <span className="tabular">{term._count.exams} exams</span>
                    <span className="tabular">{term._count.charges} charges</span>
                    <span className="tabular">{term._count.timetables} timetables</span>
                    <ChevronRight className="size-4 text-muted transition-transform group-hover:translate-x-0.5" />
                  </div>
                </Link>
              );
            })}
          </div>
        </Card>
      ) : (
        <Card className="p-5">
          <EmptyState
            icon={CalendarRange}
            title="No terms yet"
            description="Add a term to schedule exams, bill fees and generate timetables."
            action={
              <Link href="/terms/new" className={buttonStyles("primary", "sm")}>
                <Plus className="size-3.5" /> Add term
              </Link>
            }
          />
        </Card>
      )}
    </>
  );
}
