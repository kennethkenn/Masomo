import Link from "next/link";
import { redirect } from "next/navigation";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { requireModule } from "@/lib/rbac";
import { Alert, Card, PageHeader } from "@/components/ui";
import { PaymentForm } from "./payment-form";

export default async function CollectPaymentPage() {
  await requireCapability("finance.manage");
  const school = await requireSchool();
  if (!requireModule(school.modules, "FINANCE")) redirect("/forbidden");

  const [students, terms] = await Promise.all([
    db.student.findMany({
      where: { schoolId: school.id },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
      select: { id: true, admNo: true, firstName: true, lastName: true, class: { select: { name: true } } },
    }),
    db.term.findMany({
      where: { schoolId: school.id },
      orderBy: [{ year: "desc" }, { label: "asc" }],
      select: { id: true, label: true, year: true, isActive: true, status: true },
    }),
  ]);

  return (
    <>
      <PageHeader title="Collect payment" />

      {students.length === 0 || terms.length === 0 ? (
        <div className="mb-4 max-w-2xl space-y-2.5">
          {students.length === 0 ? (
            <Alert tone="warning">
              No learners on roll yet.{" "}
              <Link href="/students/new" className="font-semibold underline">
                Admit a learner
              </Link>{" "}
              first.
            </Alert>
          ) : null}
          {terms.length === 0 ? (
            <Alert tone="warning">
              No terms configured.{" "}
              <Link href="/terms/new" className="font-semibold underline">
                Add a term
              </Link>{" "}
              first.
            </Alert>
          ) : null}
        </div>
      ) : null}

      <Card className="max-w-2xl p-5 sm:p-6">
        <PaymentForm students={students} terms={terms} />
      </Card>
    </>
  );
}
