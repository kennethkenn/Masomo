import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, CalendarDays, Plus } from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { can, requireModule } from "@/lib/rbac";
import { formatDate } from "@/lib/domain/format";
import {
  Alert,
  Badge,
  Card,
  EmptyState,
  PageHeader,
  TableShell,
  Td,
  Th,
  buttonStyles,
} from "@/components/ui";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const STATUS_TONES: Record<string, "success" | "neutral"> = {
  DRAFT: "neutral",
  PUBLISHED: "success",
};

export default async function TimetablePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requireCapability("timetable.view");
  const school = await requireSchool();
  if (!requireModule(school.modules, "TIMETABLE")) redirect("/forbidden");
  const params = await searchParams;
  const canManage = can(user.role, "timetable.manage");
  const error = Array.isArray(params.error) ? params.error[0] : params.error;

  const timetables = await db.timetable.findMany({
    where: { schoolId: school.id },
    orderBy: [{ version: "desc" }, { createdAt: "desc" }],
    include: {
      term: { select: { id: true, label: true, year: true } },
      _count: { select: { lessons: true } },
    },
    take: 200,
  });

  return (
    <>
      <PageHeader
        title="Timetable"
        actions={
          canManage ? (
            <Link href="/timetable/new" className={buttonStyles("primary")}>
              <Plus className="size-3.5" /> New timetable
            </Link>
          ) : null
        }
      />

      {error ? (
        <div className="mb-4">
          <Alert tone="danger">{error}</Alert>
        </div>
      ) : null}

      <Card className="overflow-hidden">
        {timetables.length ? (
          <TableShell>
            <table className="table mb-0">
              <thead>
                <tr>
                  <Th>Term</Th>
                  <Th>Version</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Lessons</Th>
                  <Th>Generated</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {timetables.map((tt) => (
                  <tr key={tt.id}>
                    <Td>
                      <Link
                        href={`/timetable/${tt.id}`}
                        className="text-[13px] font-medium text-ink hover:text-brand"
                      >
                        {tt.term ? `${tt.term.label} ${tt.term.year}` : "-"}
                      </Link>
                    </Td>
                    <Td>
                      <span className="tabular text-xs text-muted">v{tt.version}</span>
                    </Td>
                    <Td>
                      <Badge tone={STATUS_TONES[tt.status] ?? "neutral"}>
                        {tt.status.charAt(0) + tt.status.slice(1).toLowerCase()}
                      </Badge>
                    </Td>
                    <Td className="text-right">
                      <span className="tabular text-[13px] text-ink">{tt._count.lessons}</span>
                    </Td>
                    <Td>
                      <span className="tabular text-xs text-muted">{formatDate(tt.createdAt)}</span>
                    </Td>
                    <Td className="text-right">
                      <Link
                        href={`/timetable/${tt.id}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-ink"
                      >
                        View <ArrowRight className="size-3" />
                      </Link>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableShell>
        ) : (
          <div className="p-5">
            <EmptyState
              icon={CalendarDays}
              title="No timetables yet"
              description="Generate a schedule to assign subjects and teachers across the week."
              action={
                canManage ? (
                  <Link href="/timetable/new" className={buttonStyles("primary", "sm")}>
                    <Plus className="size-3.5" /> New timetable
                  </Link>
                ) : null
              }
            />
          </div>
        )}
      </Card>
    </>
  );
}
