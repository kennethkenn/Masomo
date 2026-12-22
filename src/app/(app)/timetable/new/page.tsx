import { redirect } from "next/navigation";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { requireModule } from "@/lib/rbac";
import { Card, MetricStrip, PageHeader } from "@/components/ui";
import { TimetableGeneratorForm } from "./generator-form";

export default async function NewTimetablePage() {
  await requireCapability("timetable.manage");
  const school = await requireSchool();
  if (!requireModule(school.modules, "TIMETABLE")) redirect("/forbidden");

  const [terms, classesCount, subjectsCount, staffCount] = await Promise.all([
    db.term.findMany({
      where: { schoolId: school.id },
      orderBy: [{ year: "desc" }, { label: "asc" }],
      select: { id: true, label: true, year: true, status: true, isActive: true },
    }),
    db.schoolClass.count({ where: { schoolId: school.id } }),
    db.subject.count({ where: { schoolId: school.id } }),
    db.staffMember.count({ where: { schoolId: school.id, status: "ACTIVE" } }),
  ]);

  return (
    <>
      <PageHeader title="Generate timetable" />

      <div className="max-w-2xl space-y-5">
        <MetricStrip
          items={[
            { label: "Classes", value: String(classesCount) },
            { label: "Subjects", value: String(subjectsCount) },
            { label: "Active staff", value: String(staffCount) },
          ]}
        />

        <Card className="p-5 sm:p-6">
          <TimetableGeneratorForm
            terms={terms}
            classesCount={classesCount}
            subjectsCount={subjectsCount}
            staffCount={staffCount}
          />
        </Card>
      </div>
    </>
  );
}
