import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Settings, Wallet } from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { can, requireModule } from "@/lib/rbac";
import { formatKES } from "@/lib/domain/format";
import {
  Alert,
  Badge,
  Card,
  EmptyState,
  MetricStrip,
  PageHeader,
  TableShell,
  Td,
  Th,
  buttonStyles,
} from "@/components/ui";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function FinancePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requireCapability("finance.view");
  const school = await requireSchool();
  if (!requireModule(school.modules, "FINANCE")) redirect("/forbidden");
  const params = await searchParams;
  const canManage = can(user.role, "finance.manage");
  const error = Array.isArray(params.error) ? params.error[0] : params.error;

  const [charges, payments, students] = await Promise.all([
    db.charge.findMany({
      where: { schoolId: school.id },
      orderBy: [{ createdAt: "desc" }],
      include: {
        student: { select: { id: true, admNo: true, firstName: true, lastName: true } },
        term: { select: { id: true, label: true, year: true } },
        items: true,
      },
      take: 200,
    }),
    db.payment.findMany({
      where: { schoolId: school.id },
      orderBy: [{ paidAt: "desc" }],
      select: { studentId: true, termId: true, amount: true },
      take: 500,
    }),
    db.student.count({ where: { schoolId: school.id, status: "ACTIVE" } }),
  ]);

  const totalCharged = charges.reduce((sum, c) => sum + c.items.reduce((s, i) => s + i.amount, 0), 0);
  const totalPaid = payments.reduce((sum, p) => sum + p.amount, 0);
  const arrears = Math.max(0, totalCharged - totalPaid);

  return (
    <>
      <PageHeader
        title="Finance"
        actions={
          <>
            {canManage ? (
              <Link href="/finance/structure" className={buttonStyles("secondary")}>
                <Settings className="size-3.5" /> Fee structures
              </Link>
            ) : null}
            {canManage ? (
              <Link href="/finance/collect" className={buttonStyles("primary")}>
                <Wallet className="size-3.5" /> Collect payment
              </Link>
            ) : null}
          </>
        }
      />

      {error ? (
        <div className="mb-4">
          <Alert tone="danger">{error}</Alert>
        </div>
      ) : null}

      <MetricStrip
        className="mb-5"
        items={[
          { label: "Billed", value: formatKES(totalCharged, { compact: true }) },
          { label: "Received", value: formatKES(totalPaid, { compact: true }) },
          {
            label: "Arrears",
            value: formatKES(arrears, { compact: true }),
            tone: arrears > 0 ? "warning" : "default",
          },
          {
            label: "Learners billed",
            value: String(charges.length),
            hint: `of ${students} active`,
          },
        ]}
      />

      <Card className="overflow-hidden">
        {charges.length ? (
          <TableShell>
            <table className="table mb-0">
              <thead>
                <tr>
                  <Th>Learner</Th>
                  <Th>Term</Th>
                  <Th className="text-right">Charged</Th>
                  <Th className="text-right">Paid</Th>
                  <Th className="text-right">Balance</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {charges.map((charge) => {
                  const charged = charge.items.reduce((s, i) => s + i.amount, 0);
                  const paid = payments
                    .filter((p) => p.studentId === charge.studentId && p.termId === charge.termId)
                    .reduce((s, p) => s + p.amount, 0);
                  const balance = Math.max(0, charged - paid);
                  return (
                    <tr key={charge.id}>
                      <Td>
                        <Link href={`/students/${charge.studentId}`} className="block hover:text-brand">
                          <span className="block text-[13px] font-medium text-ink">
                            {charge.student.firstName} {charge.student.lastName}
                          </span>
                          <span className="block font-mono text-xs text-muted">
                            {charge.student.admNo}
                          </span>
                        </Link>
                      </Td>
                      <Td>
                        <span className="text-[13px] text-ink">
                          {charge.term ? `${charge.term.label} ${charge.term.year}` : "—"}
                        </span>
                      </Td>
                      <Td className="text-right">
                        <span className="tabular text-[13px] text-ink">{formatKES(charged)}</span>
                      </Td>
                      <Td className="text-right">
                        <span className="tabular text-[13px] text-muted">{formatKES(paid)}</span>
                      </Td>
                      <Td className="text-right">
                        <Badge tone={balance > 0 ? "warning" : "success"}>
                          {balance > 0 ? formatKES(balance) : "Cleared"}
                        </Badge>
                      </Td>
                      <Td className="text-right">
                        <Link
                          href={`/students/${charge.studentId}`}
                          className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-ink"
                        >
                          Statement <ArrowRight className="size-3" />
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
              icon={Wallet}
              title="No fee charges yet"
              description="Configure a fee structure by class and term to bill learners."
              action={
                canManage ? (
                  <Link href="/finance/structure" className={buttonStyles("primary", "sm")}>
                    Set up fee structures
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
