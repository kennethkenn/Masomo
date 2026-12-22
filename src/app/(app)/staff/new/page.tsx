import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { Card, PageHeader } from "@/components/ui";
import { StaffForm } from "../staff-form";

export default async function NewStaffPage() {
  await requireCapability("staff.manage");
  await requireSchool();

  return (
    <>
      <PageHeader title="Add staff member" />
      <Card className="max-w-2xl p-5 sm:p-6">
        <StaffForm mode="create" />
      </Card>
    </>
  );
}
