import {
  BookOpenCheck,
  CalendarDays,
  ClipboardCheck,
  FileBarChart,
  MessageSquareText,
  Package,
  Save,
  ShieldAlert,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import type { ModuleKey } from "@/lib/rbac";
import { Alert, Badge, Button, Card, PageHeader } from "@/components/ui";
import { updateModules } from "../actions";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const MODULE_COPY: Record<
  ModuleKey,
  { title: string; description: string; icon: LucideIcon }
> = {
  TIMETABLE: {
    title: "Timetable",
    description: "Class and educator weekly schedules.",
    icon: CalendarDays,
  },
  EXAMS: {
    title: "Exams & results",
    description: "Exams, mark capture and grading.",
    icon: ClipboardCheck,
  },
  FINANCE: {
    title: "Finance",
    description: "Fee structures, charges, receipts and arrears.",
    icon: Wallet,
  },
  REPORTS: {
    title: "Reports",
    description: "Report cards, rankings and fee statements.",
    icon: FileBarChart,
  },
  DISCIPLINE: {
    title: "Discipline",
    description: "Conduct incidents, severity and follow-up actions.",
    icon: ShieldAlert,
  },
  LESSON_PLANS: {
    title: "Lesson plans",
    description: "Schemes of work and lesson plan approvals.",
    icon: BookOpenCheck,
  },
  INVENTORY: {
    title: "Inventory & assets",
    description: "Equipment, stock levels and the asset register.",
    icon: Package,
  },
  COMMUNICATION: {
    title: "Parent communication",
    description: "Messages, calls and notices shared with guardians.",
    icon: MessageSquareText,
  },
};

const ORDER: ModuleKey[] = [
  "TIMETABLE",
  "EXAMS",
  "FINANCE",
  "REPORTS",
  "DISCIPLINE",
  "LESSON_PLANS",
  "INVENTORY",
  "COMMUNICATION",
];

export default async function ModulesPage({ searchParams }: { searchParams: SearchParams }) {
  await requireCapability("settings.manage");
  const school = await requireSchool();
  const params = await searchParams;

  const rows = await db.moduleToggle.findMany({ where: { schoolId: school.id } });
  const state = new Map(rows.map((row) => [row.key as ModuleKey, row.enabled]));
  const updated = params.updated === "1";

  return (
    <>
      <PageHeader
        title="Modules"
        description="Disabled modules are hidden from navigation; existing records are preserved."
      />

      {updated ? (
        <div className="mb-4">
          <Alert tone="success">Module settings saved.</Alert>
        </div>
      ) : null}

      <form action={updateModules} className="max-w-3xl">
        <Card className="overflow-hidden">
          <div className="divide-y divide-line">
            {ORDER.map((key) => {
              const copy = MODULE_COPY[key];
              const Icon = copy.icon;
              const isOn = state.get(key) !== false;
              return (
                <label
                  key={key}
                  className="flex cursor-pointer items-center gap-3.5 px-5 py-4 transition-colors hover:bg-canvas/50"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-md bg-canvas text-muted">
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="text-[13px] font-semibold text-ink">{copy.title}</span>
                      <Badge tone={isOn ? "success" : "neutral"}>{isOn ? "On" : "Off"}</Badge>
                    </span>
                    <span className="mt-0.5 block text-xs text-muted">{copy.description}</span>
                  </span>
                  <input
                    type="checkbox"
                    name="modules"
                    value={key}
                    defaultChecked={isOn}
                    className="form-check-input mt-0 size-4 shrink-0"
                  />
                </label>
              );
            })}
          </div>
          <div className="flex justify-end border-t border-line bg-canvas/40 px-5 py-3">
            <Button type="submit">
              <Save className="size-3.5" /> Save
            </Button>
          </div>
        </Card>
      </form>
    </>
  );
}
