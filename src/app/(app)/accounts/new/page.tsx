import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { ROLE_LABELS, ROLE_ORDER, ROLE_SUMMARIES } from "@/lib/rbac";
import { Card, PageHeader } from "@/components/ui";
import { AccountForm } from "../account-form";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function NewAccountPage({ searchParams }: { searchParams: SearchParams }) {
  await requireCapability("accounts.manage");
  const school = await requireSchool();
  const params = await searchParams;
  const staffParam = (Array.isArray(params.staff) ? params.staff[0] : params.staff) ?? "";

  const staff = await db.staffMember.findMany({
    where: { schoolId: school.id, user: { is: null } },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  const preselected = staff.some((member) => member.id === staffParam) ? staffParam : "";

  return (
    <>
      <PageHeader title="Add account" />

      <div className="grid max-w-4xl gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card className="p-5 sm:p-6">
          <AccountForm
            mode="create"
            staffOptions={staff}
            account={{ staffId: preselected || null }}
          />
        </Card>

        <Card className="h-fit p-5">
          <h2 className="text-sm font-semibold text-ink">Roles</h2>
          <dl className="mt-3 divide-y divide-line text-xs">
            {ROLE_ORDER.map((role) => (
              <div key={role} className="py-2.5 first:pt-0 last:pb-0">
                <dt className="font-semibold text-ink">{ROLE_LABELS[role]}</dt>
                <dd className="mt-0.5 text-muted">{ROLE_SUMMARIES[role]}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>
    </>
  );
}
