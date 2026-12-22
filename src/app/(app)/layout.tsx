import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import type { ModuleKey } from "@/lib/rbac";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");

  const { user } = session;
  const school = user.school;

  if (!school.setupCompletedAt) redirect("/setup");

  const [modules, term] = await Promise.all([
    db.moduleToggle.findMany({
      where: { schoolId: school.id },
      select: { key: true, enabled: true },
    }),
    db.term.findFirst({
      where: { schoolId: school.id, isActive: true },
      select: { label: true, year: true },
    }),
  ]);

  return (
    <AppShell
      user={{
        name: user.name,
        email: user.email,
        role: user.role,
        mustChangePassword: user.mustChangePassword,
      }}
      school={{
        name: school.name,
        primaryColor: school.primaryColor,
        logoPath: school.logoPath,
        modules: modules.map((module) => ({
          key: module.key as ModuleKey,
          enabled: module.enabled,
        })),
      }}
      term={term ? { label: term.label, year: term.year } : null}
    >
      {children}
    </AppShell>
  );
}
