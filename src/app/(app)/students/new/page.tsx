import Link from "next/link";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { nextAdmissionNumber } from "@/lib/data/students";
import { db } from "@/lib/db";
import { Alert, Card, PageHeader } from "@/components/ui";
import { StudentForm } from "../student-form";

export default async function NewStudentPage() {
  await requireCapability("students.manage");
  const school = await requireSchool();

  const [classes, admNo] = await Promise.all([
    db.schoolClass.findMany({
      where: { schoolId: school.id },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    nextAdmissionNumber(school.id),
  ]);

  return (
    <>
      <PageHeader title="Admit learner" />

      {classes.length === 0 ? (
        <div className="mb-4 max-w-2xl">
          <Alert tone="warning">
            No classes exist yet. Add them under{" "}
            <Link href="/settings/academic" className="font-semibold underline">
              Academic structure
            </Link>{" "}
            to assign placement.
          </Alert>
        </div>
      ) : null}

      <Card className="max-w-2xl p-5 sm:p-6">
        <StudentForm mode="create" classes={classes} defaultAdmNo={admNo} />
      </Card>
    </>
  );
}
