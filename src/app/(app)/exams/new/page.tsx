import Link from "next/link";
import { redirect } from "next/navigation";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { requireModule } from "@/lib/rbac";
import { Alert, Card, PageHeader } from "@/components/ui";
import { ExamForm } from "./exam-form";

export default async function NewExamPage() {
  await requireCapability("exams.manage");
  const school = await requireSchool();
  if (!requireModule(school.modules, "EXAMS")) redirect("/forbidden");

  const [terms, subjects] = await Promise.all([
    db.term.findMany({
      where: { schoolId: school.id },
      orderBy: [{ year: "desc" }, { label: "asc" }],
      select: { id: true, label: true, year: true, status: true, isActive: true },
    }),
    db.subject.findMany({
      where: { schoolId: school.id },
      orderBy: [{ name: "asc" }],
      select: { id: true, name: true, code: true },
    }),
  ]);

  return (
    <>
      <PageHeader title="New exam" />

      {terms.length === 0 || subjects.length === 0 ? (
        <div className="mb-4 max-w-2xl space-y-2.5">
          {terms.length === 0 ? (
            <Alert tone="warning">
              No terms exist yet. Add a term under{" "}
              <Link href="/terms" className="font-semibold underline">
                Terms
              </Link>{" "}
              first.
            </Alert>
          ) : null}
          {subjects.length === 0 ? (
            <Alert tone="warning">
              No subjects exist yet. Add subjects under{" "}
              <Link href="/settings/academic" className="font-semibold underline">
                Academic structure
              </Link>{" "}
              first.
            </Alert>
          ) : null}
        </div>
      ) : null}

      <Card className="max-w-2xl p-5 sm:p-6">
        <ExamForm mode="create" terms={terms} subjects={subjects} />
      </Card>
    </>
  );
}
