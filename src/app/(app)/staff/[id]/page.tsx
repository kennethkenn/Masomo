import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  CalendarClock,
  GraduationCap,
  Layers3,
  LogIn,
  Mail,
  Phone,
  Save,
  Trash2,
} from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { can, ROLE_LABELS, type Role } from "@/lib/rbac";
import { formatDate } from "@/lib/domain/format";
import {
  STAFF_STATUS_LABELS,
  STAFF_STATUS_TONES,
  type StaffStatusValue,
} from "@/lib/domain/staff";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  SectionHeading,
} from "@/components/ui";
import { initials } from "@/lib/utils";
import { deleteStaff, setStaffAssignments } from "../actions";
import { StaffForm } from "../staff-form";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function noticeFor(params: Record<string, string | string[] | undefined>) {
  const value = (key: string) => {
    const entry = params[key];
    return Array.isArray(entry) ? entry[0] : entry;
  };
  if (value("error")) return { tone: "danger" as const, message: value("error")! };
  if (value("created")) return { tone: "success" as const, message: "Staff member added." };
  if (value("updated")) return { tone: "success" as const, message: "Staff record updated." };
  if (value("assignments")) return { tone: "success" as const, message: "Teaching assignments saved." };
  return null;
}

export default async function StaffProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: SearchParams;
}) {
  const user = await requireCapability("staff.view");
  const school = await requireSchool();
  const { id } = await params;
  const query = await searchParams;
  const notice = noticeFor(query);
  const canManage = can(user.role, "staff.manage");
  const canAssign = can(user.role, "academic.manage");

  const [member, subjects, classes] = await Promise.all([
    db.staffMember.findFirst({
      where: { id, schoolId: school.id },
      include: {
        user: { select: { id: true, email: true, status: true, lastLoginAt: true } },
        subjects: { include: { subject: { select: { id: true, name: true, code: true } } } },
        classes: { include: { class: { select: { id: true, name: true } } } },
        classTeacherOf: { select: { id: true, name: true } },
        allocations: {
          include: {
            subject: { select: { name: true, code: true } },
            class: { select: { name: true } },
          },
          orderBy: [{ class: { name: "asc" } }, { subject: { name: "asc" } }],
        },
        _count: { select: { lessons: true, allocations: true, classTeacherOf: true } },
      },
    }),
    db.subject.findMany({
      where: { schoolId: school.id },
      orderBy: { name: "asc" },
      select: { id: true, name: true, code: true },
    }),
    db.schoolClass.findMany({
      where: { schoolId: school.id },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  if (!member) notFound();

  const statusTone = STAFF_STATUS_TONES[member.status as StaffStatusValue];
  const assignedSubjectIds = new Set(member.subjects.map((entry) => entry.subjectId));
  const assignedClassIds = new Set(member.classes.map((entry) => entry.classId));
  const weeklyPeriods = member.allocations.reduce(
    (total, allocation) => total + allocation.periodsPerWeek,
    0,
  );
  const linked =
    (member.user ? 1 : 0) +
    member._count.lessons +
    member._count.allocations +
    member._count.classTeacherOf;

  return (
    <>
      <PageHeader
        eyebrow={ROLE_LABELS[member.role as Role]}
        title={member.name}
        description={`${member.tsc ? `TSC ${member.tsc} · ` : ""}Joined ${formatDate(member.joinedAt)} · ${
          member.maxPerDay
        } period${member.maxPerDay === 1 ? "" : "s"} per day`}
        meta={
          <>
            <Badge tone={statusTone}>{STAFF_STATUS_LABELS[member.status as StaffStatusValue]}</Badge>
            {member.user ? <Badge tone="brand">Has login</Badge> : <Badge tone="neutral">No login</Badge>}
          </>
        }
      />

      {notice ? (
        <div className="mb-5">
          <Alert tone={notice.tone}>{notice.message}</Alert>
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <Card className="p-6">
            <div className="flex items-center gap-3">
              <Avatar initials={member.initials || initials(member.name)} size="lg" />
              <div>
                <p className="text-sm font-semibold text-ink">{member.name}</p>
                <p className="text-xs text-muted">
                  {ROLE_LABELS[member.role as Role]} · {STAFF_STATUS_LABELS[member.status as StaffStatusValue]}
                </p>
              </div>
            </div>

            <dl className="mt-5 grid gap-x-6 gap-y-4 text-xs sm:grid-cols-2">
              {[
                ["TSC number", member.tsc || "—"],
                ["Phone", member.phone || "—"],
                ["Email", member.email || "—"],
                ["Joined", formatDate(member.joinedAt)],
                ["Max periods/day", String(member.maxPerDay)],
                ["Initials", member.initials || "—"],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs font-bold uppercase text-muted">
                    {label}
                  </dt>
                  <dd className="mt-1 text-sm font-medium text-ink">{value}</dd>
                </div>
              ))}
            </dl>

            {canManage ? (
              <details className="mt-6 rounded-md border border-line bg-canvas/40 p-4">
                <summary className="cursor-pointer text-xs font-semibold text-brand">
                  Edit staff details
                </summary>
                <div className="mt-4">
                  <StaffForm
                    mode="edit"
                    member={{
                      id: member.id,
                      name: member.name,
                      initials: member.initials,
                      tsc: member.tsc,
                      role: member.role,
                      status: member.status,
                      maxPerDay: member.maxPerDay,
                      phone: member.phone,
                      email: member.email,
                      joinedAt: member.joinedAt.toISOString(),
                    }}
                  />
                </div>
              </details>
            ) : null}
          </Card>

          <Card className="p-6">
            <SectionHeading
              title="Teaching assignments"
              description="Subjects and classes this person teaches. Used to scope marks entry and timetables."
            />
            {canAssign ? (
              <form action={setStaffAssignments} className="mt-4 space-y-5">
                <input type="hidden" name="id" value={member.id} />

                <div>
                  <p className="mb-2 text-xs font-bold uppercase text-muted">
                    Subjects
                  </p>
                  {subjects.length ? (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {subjects.map((subject) => (
                        <label
                          key={subject.id}
                          className="flex cursor-pointer items-center gap-2 rounded-md border border-line px-3 py-2 text-xs has-[:checked]:border-brand has-[:checked]:bg-canvas"
                        >
                          <input
                            type="checkbox"
                            name="subjectIds"
                            value={subject.id}
                            defaultChecked={assignedSubjectIds.has(subject.id)}
                            className="size-3.5 rounded border-line accent-[var(--brand)]"
                          />
                          <span className="font-medium text-ink">{subject.name}</span>
                          <span className="ml-auto font-mono text-xs text-muted">{subject.code}</span>
                        </label>
                      ))}
                    </div>
                  ) : (
                    <p className="rounded-md bg-canvas/60 px-3 py-2.5 text-xs text-muted">
                      No subjects exist yet. Add them under academic structure.
                    </p>
                  )}
                </div>

                <div>
                  <p className="mb-2 text-xs font-bold uppercase text-muted">
                    Classes
                  </p>
                  {classes.length ? (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {classes.map((klass) => (
                        <label
                          key={klass.id}
                          className="flex cursor-pointer items-center gap-2 rounded-md border border-line px-3 py-2 text-xs has-[:checked]:border-brand has-[:checked]:bg-canvas"
                        >
                          <input
                            type="checkbox"
                            name="classIds"
                            value={klass.id}
                            defaultChecked={assignedClassIds.has(klass.id)}
                            className="size-3.5 rounded border-line accent-[var(--brand)]"
                          />
                          <span className="font-medium text-ink">{klass.name}</span>
                        </label>
                      ))}
                    </div>
                  ) : (
                    <p className="rounded-md bg-canvas/60 px-3 py-2.5 text-xs text-muted">
                      No classes exist yet.
                    </p>
                  )}
                </div>

                <Button type="submit" size="sm">
                  <Save className="size-3.5" /> Save assignments
                </Button>
              </form>
            ) : (
              <div className="mt-4 grid gap-2 text-xs text-muted sm:grid-cols-2">
                <div>
                  <p className="mb-1 font-semibold text-ink">Subjects</p>
                  {member.subjects.length
                    ? member.subjects.map((entry) => <p key={entry.subjectId}>{entry.subject.name}</p>)
                    : "None"}
                </div>
                <div>
                  <p className="mb-1 font-semibold text-ink">Classes</p>
                  {member.classes.length
                    ? member.classes.map((entry) => <p key={entry.classId}>{entry.class.name}</p>)
                    : "None"}
                </div>
              </div>
            )}
          </Card>

          <Card className="p-6">
            <SectionHeading
              title="Allocations"
              description="Subject-and-class allocations that feed the timetable."
            />
            {member.allocations.length ? (
              <ul className="mt-4 divide-y divide-line text-xs">
                {member.allocations.map((allocation) => (
                  <li key={allocation.id} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="inline-flex items-center gap-2">
                      <Layers3 className="size-3.5 text-muted" />
                      <span className="font-medium text-ink">{allocation.class.name}</span>
                      <span className="text-muted">{allocation.subject.name}</span>
                    </span>
                    <span className="tabular text-muted">
                      {allocation.periodsPerWeek} period{allocation.periodsPerWeek === 1 ? "" : "s"}/wk
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-4">
                <EmptyState
                  icon={CalendarClock}
                  title="No allocations yet"
                  description="Allocations are created when the timetable is set up for a term."
                />
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="p-6">
            <SectionHeading title="Login account" description="Optional access to the workspace." />
            {member.user ? (
              <div className="mt-4 space-y-3 text-xs">
                <div className="flex items-center gap-2 text-muted">
                  <LogIn className="size-3.5" /> <span className="text-ink">{member.user.email}</span>
                </div>
                <div className="flex items-center justify-between rounded-md bg-canvas/60 px-3 py-2">
                  <span className="text-muted">Account status</span>
                  <Badge tone={member.user.status === "ACTIVE" ? "success" : "danger"}>
                    {member.user.status === "ACTIVE" ? "Active" : "Suspended"}
                  </Badge>
                </div>
                <p className="text-xs text-muted">
                  Last sign-in {member.user.lastLoginAt ? formatDate(member.user.lastLoginAt) : "never"}.
                </p>
                {can(user.role, "accounts.manage") ? (
                  <Link
                    href={`/accounts/${member.user.id}`}
                    className="inline-flex text-xs font-semibold text-brand hover:underline"
                  >
                    Manage account
                  </Link>
                ) : null}
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <p className="text-xs leading-5 text-muted">
                  This staff member cannot sign in. Add an account to give them scoped access.
                </p>
                {can(user.role, "accounts.manage") ? (
                  <Link
                    href={`/accounts/new?staff=${member.id}`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:underline"
                  >
                    <LogIn className="size-3.5" /> Create a login
                  </Link>
                ) : null}
              </div>
            )}
          </Card>

          <Card className="p-6">
            <SectionHeading title="Workload" description="This term." />
            <ul className="mt-4 divide-y divide-line text-xs">
              {[
                { label: "Subjects", value: member.subjects.length, icon: BookOpen },
                { label: "Classes", value: member.classes.length, icon: GraduationCap },
                { label: "Weekly periods", value: weeklyPeriods, icon: CalendarClock },
                { label: "Class teacher of", value: member.classTeacherOf.length, icon: Layers3 },
              ].map((item) => (
                <li key={item.label} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="inline-flex items-center gap-2 text-muted">
                    <item.icon className="size-3.5" /> {item.label}
                  </span>
                  <span className="tabular font-semibold text-ink">{item.value}</span>
                </li>
              ))}
            </ul>
            {member.classTeacherOf.length ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {member.classTeacherOf.map((klass) => (
                  <Badge key={klass.id} tone="neutral">
                    {klass.name}
                  </Badge>
                ))}
              </div>
            ) : null}
          </Card>

          <Card className="p-6">
            <SectionHeading title="Contact" description="How to reach this staff member." />
            <div className="mt-4 space-y-2.5 text-xs text-muted">
              <div className="flex items-center gap-2">
                <Phone className="size-3.5" /> {member.phone || "No phone"}
              </div>
              <div className="flex items-center gap-2">
                <Mail className="size-3.5" /> {member.email || "No email"}
              </div>
            </div>
          </Card>

          {canManage ? (
            <Card className="border-[var(--bs-danger-border-subtle)] p-6">
              <SectionHeading title="Delete record" description="Only when there is no history." />
              {linked > 0 ? (
                <p className="mt-3 rounded-md bg-[var(--bs-warning-bg-subtle)] px-3 py-2.5 text-xs leading-5 text-[var(--bs-warning-text-emphasis)]">
                  This person has a login, timetable duties or class teacher duties. Mark them
                  transferred or retired instead.
                </p>
              ) : (
                <details className="mt-3 rounded-md border border-line bg-canvas/60 px-3 py-2.5">
                  <summary className="cursor-pointer text-xs font-semibold text-danger">
                    I understand — show delete button
                  </summary>
                  <form action={deleteStaff} className="mt-3">
                    <input type="hidden" name="id" value={member.id} />
                    <Button type="submit" variant="danger" size="sm" className="w-full">
                      <Trash2 className="size-3.5" /> Delete {member.name}
                    </Button>
                  </form>
                </details>
              )}
            </Card>
          ) : null}
        </div>
      </div>
    </>
  );
}
