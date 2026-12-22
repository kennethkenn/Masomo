import Link from "next/link";
import { Layers3, ToggleRight } from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { can } from "@/lib/rbac";
import { Alert, Card, PageHeader, buttonStyles } from "@/components/ui";
import { SchoolForm } from "./school-form";

export default async function SettingsPage() {
  const user = await requireCapability("settings.view");
  const school = await requireSchool();
  const canManage = can(user.role, "settings.manage");

  return (
    <>
      <PageHeader
        title="Settings"
        actions={
          <>
            <Link href="/settings/academic" className={buttonStyles("secondary")}>
              <Layers3 className="size-3.5" /> Academic structure
            </Link>
            {canManage ? (
              <Link href="/settings/modules" className={buttonStyles("secondary")}>
                <ToggleRight className="size-3.5" /> Modules
              </Link>
            ) : null}
          </>
        }
      />

      {!canManage ? (
        <div className="mb-4">
          <Alert tone="info">Only a principal can edit school settings.</Alert>
        </div>
      ) : null}

      <Card className="max-w-3xl p-6">
        <SchoolForm
          readOnly={!canManage}
          school={{
            name: school.name,
            legalName: school.legalName,
            code: school.code,
            county: school.county,
            subCounty: school.subCounty,
            address: school.address,
            phone: school.phone,
            email: school.email,
            website: school.website,
            motto: school.motto,
            primaryColor: school.primaryColor,
            logoPath: school.logoPath,
          }}
        />
      </Card>
    </>
  );
}
