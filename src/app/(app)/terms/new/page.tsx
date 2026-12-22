import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { Card, PageHeader } from "@/components/ui";
import { TermForm } from "../term-form";

export default async function NewTermPage() {
  await requireCapability("terms.manage");
  const school = await requireSchool();

  const [latest, active] = await Promise.all([
    db.term.findFirst({
      where: { schoolId: school.id },
      orderBy: [{ year: "desc" }, { opens: "desc" }],
      select: { year: true },
    }),
    db.term.findFirst({
      where: { schoolId: school.id, isActive: true },
      select: { year: true },
    }),
  ]);

  const defaultYear = active?.year ?? latest?.year ?? new Date().getFullYear();

  return (
    <>
      <PageHeader title="New term" />
      <Card className="max-w-2xl p-5 sm:p-6">
        <TermForm mode="create" defaultYear={defaultYear} />
      </Card>
    </>
  );
}
