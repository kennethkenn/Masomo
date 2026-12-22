import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  CalendarDays,
  FileBarChart,
  FileText,
  GraduationCap,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { can, requireModule, type Capability, type Role } from "@/lib/rbac";
import {
  Alert,
  Card,
  EmptyState,
  PageHeader,
  buttonStyles,
} from "@/components/ui";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

interface ReportLink {
  href: string;
  label: string;
  detail: string;
  icon: LucideIcon;
  capability: Capability;
}

const REPORT_INTRO: Record<Role, string> = {
  PRINCIPAL: "Results, fees and the school overview.",
  DOS: "Academic results and the term overview. Fee reports stay with the bursar.",
  BURSAR: "Fee statements and the finance side of the term. Exam results stay with academics.",
  TEACHER: "Results for your classes, limited to the subjects you teach.",
};

const REPORTS: ReportLink[] = [
  {
    href: "/reports/report-card",
    label: "Report cards",
    detail: "Individual learner results for a term.",
    icon: FileText,
    capability: "reports.results",
  },
  {
    href: "/reports/class-ranking",
    label: "Class ranking",
    detail: "Learners ranked by mean mark within a class.",
    icon: GraduationCap,
    capability: "reports.results",
  },
  {
    href: "/reports/fee-statement",
    label: "Fee statements",
    detail: "Per-learner billed, paid and balance summary.",
    icon: Wallet,
    capability: "reports.finance",
  },
  {
    href: "/reports/term-summary",
    label: "Term summary",
    detail: "School overview for this term. Finance and results follow your role.",
    icon: FileBarChart,
    capability: "reports.overview",
  },
];

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requireCapability("reports.view");
  const school = await requireSchool();
  if (!requireModule(school.modules, "REPORTS")) redirect("/forbidden");
  const params = await searchParams;
  const error = Array.isArray(params.error) ? params.error[0] : params.error;

  const terms = await db.term.findMany({
    where: { schoolId: school.id },
    select: { id: true, label: true, year: true, isActive: true },
  });
  const activeTerm = terms.find((t) => t.isActive);

  return (
    <>
      <PageHeader
        title="Reports"
        description={
          activeTerm
            ? `${activeTerm.label} ${activeTerm.year} · ${REPORT_INTRO[user.role]}`
            : REPORT_INTRO[user.role]
        }
      />

      {error ? (
        <div className="mb-4">
          <Alert tone="danger">{error}</Alert>
        </div>
      ) : null}

      {!activeTerm && terms.length > 0 ? (
        <div className="mb-4">
          <Alert tone="warning">
            No active term is set. Mark a term as current under{" "}
            <Link href="/terms" className="font-semibold underline">
              Terms
            </Link>{" "}
            before generating reports.
          </Alert>
        </div>
      ) : null}

      {terms.length === 0 ? (
        <Card className="p-5">
          <EmptyState
            icon={CalendarDays}
            title="No terms configured"
            description="Add a term before generating reports."
            action={
              <Link href="/terms/new" className={buttonStyles("primary", "sm")}>
                Add term
              </Link>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {REPORTS.filter((report) => can(user.role, report.capability)).map((report) => {
            const Icon = report.icon;
            return (
              <Link
                key={report.href}
                href={report.href}
                className="card group flex flex-row items-center gap-4 p-5 transition-colors hover:border-brand/45"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-md bg-canvas text-muted transition-colors group-hover:text-brand">
                  <Icon className="size-4.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-ink">{report.label}</p>
                  <p className="mt-0.5 text-xs text-muted">{report.detail}</p>
                </div>
                <ArrowRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
