import Link from "next/link";
import { redirect } from "next/navigation";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { requireModule } from "@/lib/rbac";
import { Alert, Card, PageHeader } from "@/components/ui";
import { IndividualBillForm } from "./bill-form";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function one(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value) || "";
}

export default async function IndividualBillPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await requireCapability("finance.manage");
  const school = await requireSchool();
  if (!requireModule(school.modules, "FINANCE")) redirect("/forbidden");
  const params = await searchParams;
  const error = one(params.error);
  const requestedStudent = one(params.student);

  const [students, terms] = await Promise.all([
    db.student.findMany({
      where: { schoolId: school.id, status: "ACTIVE" },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
      select: {
        id: true,
        admNo: true,
        firstName: true,
        lastName: true,
        class: { select: { name: true } },
      },
    }),
    db.term.findMany({
      where: { schoolId: school.id },
      orderBy: [{ year: "desc" }, { label: "asc" }],
      select: { id: true, label: true, year: true, isActive: true, status: true },
    }),
  ]);

  const activeTerm = terms.find((term) => term.isActive && term.status !== "CLOSED");
  const firstOpenTerm = terms.find((term) => term.status !== "CLOSED");
  const defaultTermId = activeTerm?.id ?? firstOpenTerm?.id ?? "";
  const defaultStudentId = students.some((student) => student.id === requestedStudent)
    ? requestedStudent
    : "";

  return (
    <>
      <PageHeader
        title="Bill individual learner"
        description="Raise an ad-hoc charge outside the class fee structure."
        actions={
          <Link
            href="/finance"
            className="inline-flex items-center gap-1.5 rounded-md border border-line bg-[var(--color-surface)] px-4 py-2 text-sm font-semibold text-ink hover:bg-canvas"
          >
            Back to finance
          </Link>
        }
      />

      {error ? (
        <div className="mb-4 max-w-2xl">
          <Alert tone="danger">{error}</Alert>
        </div>
      ) : null}

      {students.length === 0 || terms.length === 0 || !defaultTermId ? (
        <div className="mb-4 max-w-2xl space-y-2.5">
          {students.length === 0 ? (
            <Alert tone="warning">
              No active learners found.{" "}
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
          ) : !defaultTermId ? (
            <Alert tone="warning">
              Every term is closed. Edit or add an open term before billing a learner.
            </Alert>
          ) : null}
        </div>
      ) : null}

      <Card className="max-w-2xl p-5 sm:p-6">
        <IndividualBillForm
          students={students}
          terms={terms}
          defaultStudentId={defaultStudentId}
          defaultTermId={defaultTermId}
        />
      </Card>
    </>
  );
}
