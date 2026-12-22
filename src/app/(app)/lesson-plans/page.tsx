import { redirect } from "next/navigation";
import { BookOpen } from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { can, isScopedRole, requireModule, ROLE_LABELS, teacherScope } from "@/lib/rbac";
import {
  LESSON_PLAN_STATUS_LABELS,
  LESSON_PLAN_STATUS_TONES,
  type LessonPlanStatusValue,
} from "@/lib/domain/operations";
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  MetricStrip,
  PageHeader,
  SectionHeading,
  Select,
  TableShell,
  Td,
  Th,
  buttonStyles,
} from "@/components/ui";
import { LessonPlanForm } from "./lesson-plan-form";
import { deleteLessonPlan, updateLessonPlanStatus } from "./actions";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function one(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value) || "";
}

export default async function LessonPlansPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requireCapability("lessonplans.view");
  const school = await requireSchool();
  if (!requireModule(school.modules, "LESSON_PLANS")) redirect("/forbidden");
  const params = await searchParams;
  const canManage = can(user.role, "lessonplans.manage");
  const scoped = isScopedRole(user.role);
  const scope = scoped && user.staff ? teacherScope(user.staff) : { classIds: [], subjectIds: [] };

  const terms = await db.term.findMany({
    where: { schoolId: school.id },
    orderBy: [{ year: "desc" }, { label: "asc" }],
    select: { id: true, label: true, year: true, isActive: true },
  });
  const activeTerm = terms.find((term) => term.isActive);
  const requestedTerm = one(params.term);
  const selectedTermId = terms.some((term) => term.id === requestedTerm)
    ? requestedTerm
    : (activeTerm?.id ?? terms[0]?.id ?? "");

  const [classes, subjects, staff] = await Promise.all([
    db.schoolClass.findMany({
      where: { schoolId: school.id, ...(scoped ? { id: { in: scope.classIds } } : {}) },
      orderBy: [{ level: "asc" }, { name: "asc" }],
      select: { id: true, name: true },
    }),
    db.subject.findMany({
      where: { schoolId: school.id, ...(scoped ? { id: { in: scope.subjectIds } } : {}) },
      orderBy: [{ code: "asc" }],
      select: { id: true, name: true, code: true },
    }),
    db.staffMember.findMany({
      where: { schoolId: school.id, status: "ACTIVE" },
      orderBy: { name: "asc" },
      select: { id: true, name: true, role: true },
    }),
  ]);

  const requestedClass = one(params.classId);
  const selectedClassId = classes.some((klass) => klass.id === requestedClass)
    ? requestedClass
    : "";
  const requestedStatus = one(params.status);
  const statusFilter = ["DRAFT", "SUBMITTED", "APPROVED"].includes(requestedStatus)
    ? requestedStatus
    : "";

  const baseWhere = {
    schoolId: school.id,
    ...(selectedTermId ? { termId: selectedTermId } : {}),
    ...(selectedClassId ? { classId: selectedClassId } : {}),
    ...(scoped ? { teacherId: user.staffId ?? "__unlinked__" } : {}),
  };

  const plans = await db.lessonPlan.findMany({
    where: baseWhere,
    orderBy: [{ week: "asc" }, { createdAt: "desc" }],
    include: {
      term: { select: { label: true, year: true } },
      class: { select: { id: true, name: true } },
      subject: { select: { id: true, name: true, code: true } },
      teacher: { select: { id: true, name: true } },
    },
  });
  const visiblePlans = statusFilter ? plans.filter((plan) => plan.status === statusFilter) : plans;
  const draftCount = plans.filter((plan) => plan.status === "DRAFT").length;
  const submittedCount = plans.filter((plan) => plan.status === "SUBMITTED").length;
  const approvedCount = plans.filter((plan) => plan.status === "APPROVED").length;

  const notice = one(params.created)
    ? "Lesson plan saved."
    : one(params.updated)
      ? "Lesson plan status updated."
      : one(params.deleted)
        ? "Lesson plan deleted."
        : null;
  const error = one(params.error) || null;
  const canCreate = canManage && Boolean(selectedTermId) && classes.length > 0 && subjects.length > 0 && (!scoped || Boolean(user.staffId));

  return (
    <>
      <PageHeader
        title="Lesson plans"
        description="Weekly scheme of work, learning objectives and lesson activities."
        meta={
          scoped ? <Badge tone="neutral">Showing your own lesson plans</Badge> : undefined
        }
      />

      {notice ? (
        <div className="mb-4">
          <Alert tone="success">{notice}</Alert>
        </div>
      ) : null}
      {error ? (
        <div className="mb-4">
          <Alert tone="danger">{error}</Alert>
        </div>
      ) : null}

      <MetricStrip
        className="mb-5"
        items={[
          { label: "Draft plans", value: String(draftCount) },
          { label: "Awaiting review", value: String(submittedCount), tone: submittedCount > 0 ? "warning" : "default" },
          { label: "Approved", value: String(approvedCount), tone: "success" },
          { label: "Total plans", value: String(plans.length) },
        ]}
      />

      <div className="grid gap-5 xl:grid-cols-[1fr_2fr]">
        <div>
          {canManage ? (
            <Card className="overflow-hidden">
              <div className="border-b border-line px-5 py-3.5">
                <SectionHeading
                  title="New lesson plan"
                  description="Capture a weekly lesson ready for review."
                />
              </div>
              {canCreate ? (
                <LessonPlanForm
                  terms={terms.map((term) => ({ id: term.id, label: term.label, year: term.year }))}
                  classes={classes}
                  subjects={subjects}
                  teachers={staff.map((member) => ({
                    id: member.id,
                    name: member.name,
                    roleLabel: ROLE_LABELS[member.role],
                  }))}
                  defaultTermId={selectedTermId}
                  showTeacherSelect={!scoped}
                />
              ) : (
                <div className="p-5">
                  <Alert tone="warning">
                    {scoped
                      ? !user.staffId
                        ? "Your account is not linked to a staff profile yet. Ask an administrator to link it before creating lesson plans."
                        : "You need assigned classes and subjects before you can create a lesson plan."
                      : "Add terms, classes and subjects before creating lesson plans."}
                  </Alert>
                </div>
              )}
            </Card>
          ) : null}
        </div>

        <div className="space-y-4">
          <form method="get" className="flex flex-wrap items-center gap-2">
            <Select
              name="term"
              defaultValue={selectedTermId}
              aria-label="Term"
              className="w-auto min-w-36"
            >
              {terms.map((term) => (
                <option key={term.id} value={term.id}>
                  {term.label} {term.year}
                  {term.isActive ? " (current)" : ""}
                </option>
              ))}
            </Select>
            <Select
              name="classId"
              defaultValue={selectedClassId}
              aria-label="Class"
              className="w-auto min-w-36"
            >
              <option value="">All classes</option>
              {classes.map((klass) => (
                <option key={klass.id} value={klass.id}>
                  {klass.name}
                </option>
              ))}
            </Select>
            <Select
              name="status"
              defaultValue={statusFilter}
              aria-label="Status"
              className="w-auto min-w-32"
            >
              <option value="">All statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="SUBMITTED">Submitted</option>
              <option value="APPROVED">Approved</option>
            </Select>
            <button type="submit" className={buttonStyles("secondary", "sm")}>
              Filter
            </button>
          </form>

          <Card className="overflow-hidden">
            <TableShell>
              <table className="table table-hover mb-0 text-left text-sm">
                <thead>
                  <tr>
                    <Th>Lesson</Th>
                    <Th>Class &amp; subject</Th>
                    <Th>Status</Th>
                    <Th className="text-right">Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {visiblePlans.length ? (
                    visiblePlans.map((plan) => {
                      const status = plan.status as LessonPlanStatusValue;
                      const isOwn = scoped ? plan.teacherId === user.staffId : true;
                      return (
                        <tr key={plan.id} className="align-top">
                          <Td>
                            <p className="text-sm font-semibold text-ink">
                              Week {plan.week} · {plan.title}
                            </p>
                            {plan.objectives ? (
                              <p className="mt-1 max-w-md whitespace-pre-line text-xs text-muted">
                                <span className="font-semibold text-ink">Objectives:</span>{" "}
                                {plan.objectives}
                              </p>
                            ) : null}
                            {plan.activities ? (
                              <p className="mt-1 max-w-md whitespace-pre-line text-xs text-muted">
                                <span className="font-semibold text-ink">Activities:</span>{" "}
                                {plan.activities}
                              </p>
                            ) : null}
                            {plan.resources ? (
                              <p className="mt-1 max-w-md text-xs text-muted">
                                <span className="font-semibold text-ink">Resources:</span>{" "}
                                {plan.resources}
                              </p>
                            ) : null}
                          </Td>
                          <Td>
                            <p className="text-xs font-medium text-ink">{plan.class.name}</p>
                            <p className="text-xs text-muted">
                              {plan.subject.name} ({plan.subject.code})
                            </p>
                            <p className="mt-1 text-[11px] text-muted">
                              {plan.teacher.name} · {plan.term.label} {plan.term.year}
                            </p>
                          </Td>
                          <Td>
                            <Badge tone={LESSON_PLAN_STATUS_TONES[status]}>
                              {LESSON_PLAN_STATUS_LABELS[status]}
                            </Badge>
                          </Td>
                          <Td className="text-right">
                            {canManage && isOwn ? (
                              <div className="flex flex-wrap justify-end gap-1.5">
                                {status === "DRAFT" ? (
                                  <form action={updateLessonPlanStatus}>
                                    <input type="hidden" name="id" value={plan.id} />
                                    <input type="hidden" name="status" value="SUBMITTED" />
                                    <Button type="submit" variant="secondary" size="sm">
                                      Submit
                                    </Button>
                                  </form>
                                ) : null}
                                {status === "SUBMITTED" && !scoped ? (
                                  <form action={updateLessonPlanStatus}>
                                    <input type="hidden" name="id" value={plan.id} />
                                    <input type="hidden" name="status" value="APPROVED" />
                                    <Button type="submit" variant="primary" size="sm">
                                      Approve
                                    </Button>
                                  </form>
                                ) : null}
                                {status === "SUBMITTED" ? (
                                  <form action={updateLessonPlanStatus}>
                                    <input type="hidden" name="id" value={plan.id} />
                                    <input type="hidden" name="status" value="DRAFT" />
                                    <Button type="submit" variant="ghost" size="sm">
                                      {scoped ? "Withdraw" : "Return to draft"}
                                    </Button>
                                  </form>
                                ) : null}
                                {status === "APPROVED" && !scoped ? (
                                  <form action={updateLessonPlanStatus}>
                                    <input type="hidden" name="id" value={plan.id} />
                                    <input type="hidden" name="status" value="DRAFT" />
                                    <Button type="submit" variant="ghost" size="sm">
                                      Reopen draft
                                    </Button>
                                  </form>
                                ) : null}
                                <form action={deleteLessonPlan}>
                                  <input type="hidden" name="id" value={plan.id} />
                                  <Button
                                    type="submit"
                                    variant="ghost"
                                    size="sm"
                                    className="text-danger hover:text-danger"
                                  >
                                    Delete
                                  </Button>
                                </form>
                              </div>
                            ) : (
                              <span className="text-xs text-muted">View only</span>
                            )}
                          </Td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={4} className="py-10">
                        <EmptyState
                          icon={BookOpen}
                          title="No lesson plans"
                          description={
                            statusFilter || selectedClassId
                              ? "No lesson plans match the selected filters."
                              : "Lesson plans created for this term will appear here."
                          }
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </TableShell>
          </Card>
        </div>
      </div>
    </>
  );
}
