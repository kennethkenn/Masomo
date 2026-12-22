import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CalendarCheck2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Lock,
  Receipt,
  Trash2,
  Wallet,
} from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/domain/format";
import {
  Alert,
  Badge,
  Button,
  Card,
  PageHeader,
  SectionHeading,
  buttonStyles,
} from "@/components/ui";
import { activateTerm, closeTerm, deleteTerm } from "../actions";
import { TermForm } from "../term-form";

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
  if (value("activated")) return { tone: "success" as const, message: "This term is now the current term." };
  if (value("closed")) return { tone: "success" as const, message: "Term closed." };
  return null;
}

export default async function TermDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: SearchParams;
}) {
  await requireCapability("terms.manage");
  const school = await requireSchool();
  const { id } = await params;
  const query = await searchParams;
  const notice = noticeFor(query);

  const term = await db.term.findFirst({
    where: { id, schoolId: school.id },
    include: {
      _count: {
        select: {
          exams: true,
          feeStructures: true,
          charges: true,
          payments: true,
          timetables: true,
        },
      },
    },
  });

  if (!term) notFound();

  const status = STATUS_COPY[term.status];
  const linked =
    term._count.exams +
    term._count.feeStructures +
    term._count.charges +
    term._count.payments +
    term._count.timetables;
  const weeks = Math.max(
    1,
    Math.round((term.closes.getTime() - term.opens.getTime()) / (7 * 86_400_000)),
  );
  const daysLeft = Math.ceil((term.closes.getTime() - Date.now()) / 86_400_000);

  return (
    <>
      <PageHeader
        title={`${term.label} · ${term.year}`}
        description={`${formatDate(term.opens, "long")} – ${formatDate(term.closes, "long")} · ${weeks} week${weeks === 1 ? "" : "s"}`}
        meta={
          <>
            <Badge tone={status.tone}>{status.label}</Badge>
            {term.isActive ? <Badge tone="brand">Current</Badge> : null}
          </>
        }
      />

      {notice ? (
        <div className="mb-5">
          <Alert tone={notice.tone}>{notice.message}</Alert>
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <Card className="p-6">
          <SectionHeading
            title="Term details"
            description="Changing the dates updates the term status automatically."
            className="mb-5"
          />
          <TermForm
            mode="edit"
            term={{
              id: term.id,
              label: term.label,
              year: term.year,
              opens: term.opens.toISOString(),
              closes: term.closes.toISOString(),
              nextTermStarts: term.nextTermStarts?.toISOString() ?? null,
            }}
          />
        </Card>

        <div className="space-y-5">
          <Card className="p-6">
            <SectionHeading title="Term state" description="What the workspace sees right now." />
            <div className="mt-4 space-y-3 text-xs text-muted">
              <div className="flex items-center justify-between gap-3 rounded-md border border-line bg-canvas/60 px-3 py-2.5">
                <span className="inline-flex items-center gap-2">
                  <Clock className="size-3.5" /> Status
                </span>
                <Badge tone={status.tone}>{status.label}</Badge>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-md border border-line bg-canvas/60 px-3 py-2.5">
                <span className="inline-flex items-center gap-2">
                  <CalendarCheck2 className="size-3.5" /> Current term
                </span>
                <span className="font-semibold text-ink">{term.isActive ? "Yes" : "No"}</span>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-md border border-line bg-canvas/60 px-3 py-2.5">
                <span className="inline-flex items-center gap-2">
                  <Clock className="size-3.5" /> Days remaining
                </span>
                <span className="tabular font-semibold text-ink">
                  {daysLeft >= 0 ? daysLeft : "Passed"}
                </span>
              </div>
            </div>

            <div className="mt-4 space-y-2">
              {term.isActive ? (
                <form action={closeTerm}>
                  <input type="hidden" name="id" value={term.id} />
                  <Button type="submit" variant="secondary" className="w-full">
                    <Lock className="size-4" /> Close this term
                  </Button>
                </form>
              ) : (
                <form action={activateTerm}>
                  <input type="hidden" name="id" value={term.id} />
                  <Button type="submit" className="w-full">
                    <CheckCircle2 className="size-4" /> Make this the current term
                  </Button>
                </form>
              )}
              <p className="text-xs leading-5 text-muted">
                {term.isActive
                  ? "Closing the term keeps all its records but removes it as the workspace default."
                  : "Activating this term makes it the default for new exams, charges and timetables."}
              </p>
            </div>
          </Card>

          <Card className="p-6">
            <SectionHeading title="Linked records" description="Records that belong to this term." />
            <ul className="mt-4 divide-y divide-line text-xs">
              {[
                { label: "Exams", value: term._count.exams, icon: ClipboardCheck },
                { label: "Fee structures", value: term._count.feeStructures, icon: Receipt },
                { label: "Student charges", value: term._count.charges, icon: Wallet },
                { label: "Payments", value: term._count.payments, icon: Receipt },
                { label: "Timetables", value: term._count.timetables, icon: CalendarCheck2 },
              ].map((item) => (
                <li key={item.label} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="inline-flex items-center gap-2 text-muted">
                    <item.icon className="size-3.5" /> {item.label}
                  </span>
                  <span className="tabular font-semibold text-ink">{item.value}</span>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="border-[var(--bs-danger-border-subtle)] p-6">
            <SectionHeading
              title="Delete term"
              description="Permanently removes this term and its calendar entry."
            />
            {term.isActive ? (
              <p className="mt-3 rounded-md bg-[var(--bs-danger-bg-subtle)] px-3 py-2.5 text-xs leading-5 text-[var(--bs-danger-text-emphasis)]">
                The current term cannot be deleted. Make another term current first.
              </p>
            ) : linked > 0 ? (
              <p className="mt-3 rounded-md bg-[var(--bs-warning-bg-subtle)] px-3 py-2.5 text-xs leading-5 text-[var(--bs-warning-text-emphasis)]">
                This term has exams, fees or timetable records attached. Close it instead so history
                stays intact.
              </p>
            ) : (
              <details className="mt-3 rounded-md border border-line bg-canvas/60 px-3 py-2.5">
                <summary className="cursor-pointer text-xs font-semibold text-danger">
                  I understand - show delete button
                </summary>
                <form action={deleteTerm} className="mt-3">
                  <input type="hidden" name="id" value={term.id} />
                  <Button type="submit" variant="danger" size="sm" className="w-full">
                    <Trash2 className="size-3.5" /> Delete {term.label} {term.year}
                  </Button>
                </form>
              </details>
            )}
          </Card>

          <Link href="/terms/new" className={buttonStyles("ghost", "sm", "w-full")}>
            Add another term
          </Link>
        </div>
      </div>
    </>
  );
}
