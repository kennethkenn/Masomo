import Link from "next/link";
import { ArrowLeft, FileText, Printer, Wallet, Users } from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { can, requireModule } from "@/lib/rbac";
import { formatDate, formatKES } from "@/lib/domain/format";
import { Badge, Button, Card, EmptyState, PageHeader, SectionHeading, TableShell, Td, Th, buttonStyles } from "@/components/ui";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function FeeStatementPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await requireCapability("reports.finance");
  const school = await requireSchool();
  if (!requireModule(school.modules, "REPORTS")) redirect("/forbidden");
  const params = await searchParams;
  const classId = (Array.isArray(params.class) ? params.class[0] : params.class) ?? "";
  const termId = (Array.isArray(params.term) ? params.term[0] : params.term) ?? "";

  const [terms, classes, students] = await Promise.all([
    db.term.findMany({
      where: { schoolId: school.id },
      orderBy: [{ year: "desc" }, { label: "asc" }],
    }),
    db.schoolClass.findMany({
      where: { schoolId: school.id },
      orderBy: [{ level: "asc" }, { name: "asc" }],
    }),
    db.student.findMany({
      where: {
        schoolId: school.id,
        status: "ACTIVE",
        ...(classId ? { classId } : {}),
      },
      orderBy: [{ class: { level: "asc" } }, { lastName: "asc" }, { firstName: "asc" }],
      include: {
        class: { select: { id: true, name: true } },
        charges: {
          where: { ...(termId ? { termId } : {}) },
          include: { items: true, term: { select: { label: true, year: true } } },
        },
        payments: {
          where: { ...(termId ? { termId } : {}) },
          include: { term: { select: { label: true, year: true } } },
        },
      },
      take: 500,
    }),
  ]);

  const activeTerm = terms.find((t) => t.isActive);
  const targetTermId = (termId ?? activeTerm?.id) ?? "";

  return (
    <>
      <PageHeader
        title="Fee statements"
        description={targetTermId ? activeTerm?.label : "All terms"}
      />

      {!activeTerm ? (
        <div className="p-6">
          <EmptyState
            icon={Wallet}
            title="No active term"
            description="Set an active term in Settings › Terms & sessions before generating fee statements."
          />
        </div>
      ) : (
        <>
          <div className="mb-6 flex flex-wrap items-center gap-3">
            <form method="get" className="flex items-center gap-2">
              <select name="class" className="form-select border-line text-xs" defaultValue={classId}>
                <option value="">All classes</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select name="term" className="form-select border-line text-xs" defaultValue={termId}>
                <option value="">All terms</option>
                {terms.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label} {t.year}
                  </option>
                ))}
              </select>
              <button type="submit" className={buttonStyles("secondary", "sm")}>
                Filter
              </button>
            </form>
          </div>

          <Card className="p-0">
            <TableShell>
              <table className="table table-hover mb-0 text-left text-sm">
                <thead>
                  <tr>
                    <Th>Learner</Th>
                    <Th>Class</Th>
                    <Th className="text-right">Charged</Th>
                    <Th className="text-right">Paid</Th>
                    <Th className="text-right">Balance</Th>
                  </tr>
                </thead>
                <tbody>
                  {students.length ? (
                    students.map((student) => {
                      const charged = student.charges.reduce(
                        (sum, c) => sum + c.items.reduce((s, i) => s + i.amount, 0),
                        0,
                      );
                      const paid = student.payments.reduce((sum, p) => sum + p.amount, 0);
                      const balance = charged - paid;
                      return (
                        <tr key={student.id} className="group hover:bg-canvas/50">
                          <Td>
                            <Link href={`/students/${student.id}`} className="block text-sm font-medium text-ink group-hover:text-brand">
                              {student.firstName} {student.lastName}
                            </Link>
                            <p className="text-xs text-muted">{student.admNo}</p>
                          </Td>
                          <Td>
                            <span className="text-xs text-muted">{student.class?.name ?? "Unassigned"}</span>
                          </Td>
                          <Td className="text-right tabular">
                            <span className="text-sm font-semibold text-ink">{formatKES(charged)}</span>
                          </Td>
                          <Td className="text-right tabular">
                            <span className="text-sm font-semibold text-ink">{formatKES(paid)}</span>
                          </Td>
                          <Td className="text-right tabular">
                            <span className={`text-sm font-semibold ${balance > 0 ? "text-danger" : "text-success"}`}>
                              {formatKES(balance)}
                            </span>
                          </Td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={5} className="text-center text-xs text-muted py-8">
                        No learners found for the selected class and term.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </TableShell>
          </Card>

          <div className="mt-4 flex items-center gap-2">
            <Button variant="ghost">
              <Printer className="size-4" /> Print statements
            </Button>
          </div>
        </>
      )}
    </>
  );
}
