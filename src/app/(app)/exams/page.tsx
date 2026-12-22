import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight, ClipboardCheck, Plus } from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { can, requireModule } from "@/lib/rbac";
import { formatDate } from "@/lib/domain/format";
import { examStatusLabel } from "@/lib/domain/defaults";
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

const STATUS_TONES: Record<string, "success" | "warning" | "neutral" | "info"> = {
  DRAFT: "neutral",
  OPEN: "info",
  LOCKED: "warning",
  PUBLISHED: "success",
};

export default async function ExamsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requireCapability("exams.view");
  const school = await requireSchool();
  if (!requireModule(school.modules, "EXAMS")) redirect("/forbidden");
  const params = await searchParams;
  const canManage = can(user.role, "exams.manage");
  const error = Array.isArray(params.error) ? params.error[0] : params.error;

  const [terms, exams] = await Promise.all([
    db.term.count({ where: { schoolId: school.id } }),
    db.exam.findMany({
      where: { schoolId: school.id },
      orderBy: [{ createdAt: "desc" }],
      include: {
        term: { select: { id: true, label: true, year: true } },
        _count: { select: { marks: true } },
      },
      take: 200,
    }),
  ]);

  return (
    <>
      <PageHeader
        title="Exams"
        actions={
          canManage ? (
            <Link href="/exams/new" className={buttonStyles("primary")}>
              <Plus className="size-3.5" /> New exam
            </Link>
          ) : null
        }
      />

      {error ? (
        <div className="mb-4">
          <Alert tone="danger">{error}</Alert>
        </div>
      ) : null}

      {terms === 0 ? (
        <div className="mb-4">
          <Alert tone="warning">
            No terms exist yet. Add one under{" "}
            <Link href="/terms" className="font-semibold underline">
              Terms
            </Link>{" "}
            before creating an exam.
          </Alert>
        </div>
      ) : null}

      <Card className="overflow-hidden">
        {exams.length ? (
          <TableShell>
            <table className="table mb-0">
              <thead>
                <tr>
                  <Th>Exam</Th>
                  <Th>Term</Th>
                  <Th>Type</Th>
                  <Th>Dates</Th>
                  <Th className="text-right">Max</Th>
                  <Th className="text-right">Marks</Th>
                  <Th>Status</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {exams.map((exam) => {
                  const tone = STATUS_TONES[exam.status] ?? "neutral";
                  return (
                    <tr key={exam.id}>
                      <Td>
                        <Link
                          href={`/exams/${exam.id}`}
                          className="text-[13px] font-medium text-ink hover:text-brand"
                        >
                          {exam.name}
                        </Link>
                      </Td>
                      <Td>
                        <span className="text-[13px] text-ink">
                          {exam.term ? `${exam.term.label} ${exam.term.year}` : "-"}
                        </span>
                      </Td>
                      <Td>
                        <span className="text-xs text-muted">{exam.type}</span>
                      </Td>
                      <Td>
                        <span className="tabular text-xs text-muted">
                          {exam.opens || exam.closes
                            ? `${formatDate(exam.opens)} – ${formatDate(exam.closes)}`
                            : "-"}
                        </span>
                      </Td>
                      <Td className="text-right">
                        <span className="tabular text-xs text-muted">{exam.maxMarks}</span>
                      </Td>
                      <Td className="text-right">
                        <span className="tabular text-xs text-ink">{exam._count.marks}</span>
                      </Td>
                      <Td>
                        <Badge tone={tone}>
                          {examStatusLabel(exam.status)}
                        </Badge>
                      </Td>
                      <Td className="text-right">
                        <Link
                          href={`/exams/${exam.id}`}
                          className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-ink"
                        >
                          Open <ChevronRight className="size-3" />
                        </Link>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableShell>
        ) : (
          <div className="p-5">
            <EmptyState
              icon={ClipboardCheck}
              title="No exams yet"
              description="Create an exam to capture marks and publish results."
              action={
                canManage ? (
                  <Link href="/exams/new" className={buttonStyles("primary", "sm")}>
                    <Plus className="size-3.5" /> New exam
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
