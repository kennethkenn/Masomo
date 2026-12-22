import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  GraduationCap,
  Layers3,
  Pencil,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { can } from "@/lib/rbac";
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  PageHeader,
  SectionHeading,
  StatCard,
  TableShell,
  Td,
  Th,
  buttonStyles,
} from "@/components/ui";
import { ClassForm } from "./class-form";
import { SubjectForm } from "./subject-form";
import {
  createGradeBand,
  deleteClass,
  deleteGradeBand,
  deleteSubject,
  updateAssessmentWeights,
  updateGradeBand,
} from "./actions";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const NOTICES: Record<string, string> = {
  "class-created": "Class added.",
  "class-updated": "Class updated.",
  "class-deleted": "Class deleted.",
  "subject-created": "Subject added.",
  "subject-updated": "Subject updated.",
  "subject-deleted": "Subject deleted.",
  "grades-updated": "Grade bands updated.",
  "weights-updated": "Assessment weights updated.",
};

function noticeFor(params: Record<string, string | string[] | undefined>) {
  const value = (key: string) => {
    const entry = params[key];
    return Array.isArray(entry) ? entry[0] : entry;
  };
  if (value("error")) return { tone: "danger" as const, message: value("error")! };
  const key = Object.keys(NOTICES).find((notice) => value(notice));
  if (key) return { tone: "success" as const, message: NOTICES[key] };
  return null;
}

export default async function AcademicSettingsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireCapability("settings.view");
  const school = await requireSchool();
  const params = await searchParams;
  const notice = noticeFor(params);
  const canManage = can(user.role, "academic.manage");

  const [classes, subjects, staff, bands, assessmentWeights, unassigned] = await Promise.all([
    db.schoolClass.findMany({
      where: { schoolId: school.id },
      orderBy: [{ level: "asc" }, { name: "asc" }],
      include: {
        classTeacher: { select: { id: true, name: true } },
        _count: { select: { students: true } },
      },
    }),
    db.subject.findMany({
      where: { schoolId: school.id },
      orderBy: [{ core: "desc" }, { name: "asc" }],
      include: { _count: { select: { marks: true, allocations: true, staff: true } } },
    }),
    db.staffMember.findMany({
      where: { schoolId: school.id, status: "ACTIVE" },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    db.gradeBand.findMany({ where: { schoolId: school.id }, orderBy: { sortOrder: "asc" } }),
    db.assessmentWeight.findMany({ where: { schoolId: school.id }, orderBy: { sortOrder: "asc" } }),
    db.student.count({ where: { schoolId: school.id, classId: null } }),
  ]);

  const teacherOptions = staff.map((member) => ({ id: member.id, name: member.name }));
  const assigned = classes.reduce((total, klass) => total + klass._count.students, 0);
  const weightByKey = new Map(assessmentWeights.map((item) => [item.key, item.weight]));
  const assessmentWeightDefaults = {
    CAT: weightByKey.get("CAT") ?? 20,
    MID_TERM: weightByKey.get("MID_TERM") ?? 20,
    END_TERM: weightByKey.get("END_TERM") ?? 60,
    MOCK: weightByKey.get("MOCK") ?? 0,
  };

  return (
    <>
      <PageHeader
        title="Academic structure"
        meta={
          <>
            <Badge tone="neutral">{classes.length} classes</Badge>
            <Badge tone="neutral">{subjects.length} subjects</Badge>
            {unassigned ? <Badge tone="warning">{unassigned} unassigned</Badge> : null}
          </>
        }
      />

      {notice ? (
        <div className="mb-5">
          <Alert tone={notice.tone}>{notice.message}</Alert>
        </div>
      ) : null}

      {!canManage ? (
        <div className="mb-5">
          <Alert tone="info">
            You can view the academic structure. Only the principal and director of studies can edit
            it.
          </Alert>
        </div>
      ) : null}

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Classes" value={String(classes.length)} hint="Streams and forms" icon={Layers3} tone="brand" />
        <StatCard label="Subjects" value={String(subjects.length)} hint="Taught this year" icon={BookOpen} tone="info" />
        <StatCard label="Learners placed" value={String(assigned)} hint={unassigned ? `${unassigned} still unassigned` : "All assigned"} icon={Users} tone={unassigned ? "warning" : "success"} />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        {/* Classes */}
        <Card className="p-6">
          <SectionHeading
            title="Classes"
            description="Forms, grades and streams. Learners are admitted into a class."
            action={
              canManage ? (
                <details className="relative">
                  <summary className={buttonStyles("primary", "sm", "list-none [&::-webkit-details-marker]:hidden")}>
                    <Plus className="size-3.5" /> Add class
                  </summary>
                  <div className="mt-4 rounded-md border border-line bg-canvas/50 p-4">
                    <ClassForm mode="create" teachers={teacherOptions} />
                  </div>
                </details>
              ) : null
            }
          />

          {classes.length ? (
            <ul className="mt-4 space-y-2.5">
              {classes.map((klass) => (
                <li key={klass.id} className="rounded-md border border-line p-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink">{klass.name}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        {klass.room ? `${klass.room} · ` : ""}
                        {klass._count.students} learner{klass._count.students === 1 ? "" : "s"} of{" "}
                        {klass.capacity}
                        {klass.classTeacher ? ` · ${klass.classTeacher.name}` : " · No class teacher"}
                      </p>
                    </div>
                    {canManage ? (
                      <div className="flex items-center gap-2">
                        <details>
                          <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-md border border-line px-2 py-1 text-xs font-medium text-muted hover:text-ink [&::-webkit-details-marker]:hidden">
                            <Pencil className="size-3" /> Edit
                          </summary>
                          <div className="mt-3 rounded-md border border-line bg-canvas/50 p-4">
                            <ClassForm
                              mode="edit"
                              teachers={teacherOptions}
                              klass={{
                                id: klass.id,
                                level: klass.level,
                                stream: klass.stream,
                                room: klass.room,
                                capacity: klass.capacity,
                                classTeacherId: klass.classTeacherId,
                              }}
                            />
                          </div>
                        </details>
                        <details>
                          <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-md border border-line px-2 py-1 text-xs font-medium text-danger hover:bg-[var(--bs-danger-bg-subtle)] [&::-webkit-details-marker]:hidden">
                            <Trash2 className="size-3" /> Delete
                          </summary>
                          <form action={deleteClass} className="mt-3">
                            <input type="hidden" name="id" value={klass.id} />
                            <Button type="submit" variant="danger" size="sm">
                              Delete {klass.name}
                            </Button>
                          </form>
                        </details>
                      </div>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-4">
              <EmptyState
                icon={GraduationCap}
                title="No classes yet"
                description="Add the classes learners will be admitted into, such as Form 1 East or Grade 4."
                action={
                  canManage ? (
                    <details>
                      <summary className={buttonStyles("primary", "sm", "list-none [&::-webkit-details-marker]:hidden")}>
                        <Plus className="size-3.5" /> Add the first class
                      </summary>
                      <div className="mt-4 text-left">
                        <ClassForm mode="create" teachers={teacherOptions} />
                      </div>
                    </details>
                  ) : null
                }
              />
            </div>
          )}
        </Card>

        {/* Subjects */}
        <Card className="p-6">
          <SectionHeading
            title="Subjects"
            description="The subjects offered, with codes used on marks sheets and reports."
            action={
              canManage ? (
                <details className="relative">
                  <summary className={buttonStyles("primary", "sm", "list-none [&::-webkit-details-marker]:hidden")}>
                    <Plus className="size-3.5" /> Add subject
                  </summary>
                  <div className="mt-4 rounded-md border border-line bg-canvas/50 p-4">
                    <SubjectForm mode="create" />
                  </div>
                </details>
              ) : null
            }
          />

          {subjects.length ? (
            <ul className="mt-4 space-y-2.5">
              {subjects.map((subject) => (
                <li key={subject.id} className="rounded-md border border-line p-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <span
                        className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-md text-xs font-bold"
                        style={{ background: subject.colorBg, color: subject.colorFg }}
                      >
                        {subject.code.slice(0, 4)}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-ink">{subject.name}</p>
                          {subject.core ? <Badge tone="brand">Core</Badge> : null}
                        </div>
                        <p className="mt-0.5 text-xs text-muted">
                          {subject._count.staff} teacher{subject._count.staff === 1 ? "" : "s"} ·{" "}
                          {subject._count.marks} marks recorded
                        </p>
                      </div>
                    </div>
                    {canManage ? (
                      <div className="flex items-center gap-2">
                        <details>
                          <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-md border border-line px-2 py-1 text-xs font-medium text-muted hover:text-ink [&::-webkit-details-marker]:hidden">
                            <Pencil className="size-3" /> Edit
                          </summary>
                          <div className="mt-3 rounded-md border border-line bg-canvas/50 p-4">
                            <SubjectForm
                              mode="edit"
                              subject={{
                                id: subject.id,
                                code: subject.code,
                                name: subject.name,
                                core: subject.core,
                                colorBg: subject.colorBg,
                                colorFg: subject.colorFg,
                              }}
                            />
                          </div>
                        </details>
                        <details>
                          <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-md border border-line px-2 py-1 text-xs font-medium text-danger hover:bg-[var(--bs-danger-bg-subtle)] [&::-webkit-details-marker]:hidden">
                            <Trash2 className="size-3" /> Delete
                          </summary>
                          <form action={deleteSubject} className="mt-3">
                            <input type="hidden" name="id" value={subject.id} />
                            <Button type="submit" variant="danger" size="sm">
                              Delete {subject.name}
                            </Button>
                          </form>
                        </details>
                      </div>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-4">
              <EmptyState
                icon={BookOpen}
                title="No subjects yet"
                description="Add the subjects taught at the school. Codes appear on marks sheets."
                action={
                  canManage ? (
                    <details>
                      <summary className={buttonStyles("primary", "sm", "list-none [&::-webkit-details-marker]:hidden")}>
                        <Plus className="size-3.5" /> Add the first subject
                      </summary>
                      <div className="mt-4 text-left">
                        <SubjectForm mode="create" />
                      </div>
                    </details>
                  ) : null
                }
              />
            </div>
          )}
        </Card>
      </div>

      {/* Grade bands */}
      <Card className="mt-6 p-6">
        <SectionHeading
          title="Grading bands"
          description="Score ranges used to grade marks and rank learners. Ranges must not overlap."
          action={
            canManage ? (
              <details>
                <summary className={buttonStyles("primary", "sm", "list-none [&::-webkit-details-marker]:hidden")}>
                  <Plus className="size-3.5" /> Add band
                </summary>
                <form action={createGradeBand} className="mt-4 grid gap-3 rounded-md border border-line bg-canvas/50 p-4 sm:grid-cols-6">
                  <Input name="label" maxLength={12} required placeholder="A" aria-label="Band label" className="h-9 text-xs" />
                  <Input name="name" maxLength={60} required placeholder="Descriptor" aria-label="Band descriptor" className="h-9 text-xs sm:col-span-2" />
                  <Input name="minScore" type="number" min={0} max={100} required placeholder="Min" aria-label="Minimum score" className="h-9 text-xs" />
                  <Input name="maxScore" type="number" min={0} max={100} required placeholder="Max" aria-label="Maximum score" className="h-9 text-xs" />
                  <Input name="points" type="number" min={0} max={20} required placeholder="Pts" aria-label="Points" className="h-9 text-xs" />
                  <input name="color" type="color" defaultValue="#E8F0EC" className="h-9 w-full rounded-md border border-line p-1 sm:col-span-1" aria-label="Band color" />
                  <div className="sm:col-span-6">
                    <Button type="submit" variant="primary" size="sm">Add grading band</Button>
                  </div>
                </form>
              </details>
            ) : null
          }
        />
        <TableShell className="mt-4">
          <table className="table table-hover mb-0">
            <thead>
              <tr>
                <Th>Band</Th>
                <Th>Descriptor</Th>
                <Th className="w-24">Min</Th>
                <Th className="w-24">Max</Th>
                <Th className="w-20">Points</Th>
                <Th className="w-24" />
              </tr>
            </thead>
            <tbody>
              {bands.map((band) => (
                <tr key={band.id}>
                  <Td>
                    {canManage ? (
                      <Input
                        form={`band-${band.id}`}
                        name="label"
                        defaultValue={band.label}
                        maxLength={12}
                        className="h-8 w-20 text-xs font-bold"
                        aria-label="Grade band label"
                      />
                    ) : (
                      <span
                        className="inline-flex size-8 items-center justify-center rounded-full text-xs font-bold"
                        style={{ background: band.color, color: "#101828" }}
                      >
                        {band.label}
                      </span>
                    )}
                  </Td>
                  <Td>
                    {canManage ? (
                      <form action={updateGradeBand} id={`band-${band.id}`} className="contents">
                        <input type="hidden" name="id" value={band.id} />
                        <Input
                          name="name"
                          defaultValue={band.name}
                          className="h-8 max-w-xs text-xs"
                          aria-label={`${band.label} descriptor`}
                        />
                      </form>
                    ) : (
                      <span className="text-xs">{band.name}</span>
                    )}
                  </Td>
                  <Td>
                    {canManage ? (
                      <Input
                        form={`band-${band.id}`}
                        name="minScore"
                        type="number"
                        min={0}
                        max={100}
                        defaultValue={band.minScore}
                        className="h-8 w-20 text-xs"
                        aria-label={`${band.label} minimum score`}
                      />
                    ) : (
                      <span className="tabular text-xs">{band.minScore}</span>
                    )}
                  </Td>
                  <Td>
                    {canManage ? (
                      <Input
                        form={`band-${band.id}`}
                        name="maxScore"
                        type="number"
                        min={0}
                        max={100}
                        defaultValue={band.maxScore}
                        className="h-8 w-20 text-xs"
                        aria-label={`${band.label} maximum score`}
                      />
                    ) : (
                      <span className="tabular text-xs">{band.maxScore}</span>
                    )}
                  </Td>
                  <Td>
                    {canManage ? (
                      <Input
                        form={`band-${band.id}`}
                        name="points"
                        type="number"
                        min={0}
                        max={20}
                        defaultValue={band.points}
                        className="h-8 w-16 text-xs"
                        aria-label={`${band.label} points`}
                      />
                    ) : (
                      <span className="tabular text-xs">{band.points}</span>
                    )}
                  </Td>
                  <Td>
                    {canManage ? (
                      <div className="flex items-center justify-end gap-2">
                        <Button form={`band-${band.id}`} type="submit" variant="secondary" size="sm">
                          Save
                        </Button>
                        <details>
                          <summary className="cursor-pointer list-none text-xs font-semibold text-danger [&::-webkit-details-marker]:hidden">
                            Remove
                          </summary>
                          <form action={deleteGradeBand} className="mt-2">
                            <input type="hidden" name="id" value={band.id} />
                            <Button type="submit" variant="danger" size="sm">Confirm remove</Button>
                          </form>
                        </details>
                      </div>
                    ) : null}
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableShell>
        <p className="mt-3 text-xs leading-5 text-muted">
          The defaults follow the CBC four-band scale (EE, ME, AE, BE). Adjust the cut-offs if your
          school reports differently.
        </p>
      </Card>

      {/* Assessment weights */}
      <Card className="mt-6 p-6">
        <SectionHeading
          title="Assessment weights"
          description="Set how CATs and examinations contribute to overall term results. The weights must total 100%."
        />
        {canManage ? (
          <form action={updateAssessmentWeights} className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["CAT", "Continuous Assessment", assessmentWeightDefaults.CAT],
              ["MID_TERM", "Mid-Term Assessment", assessmentWeightDefaults.MID_TERM],
              ["END_TERM", "End-Term Examination", assessmentWeightDefaults.END_TERM],
              ["MOCK", "Mock Examination", assessmentWeightDefaults.MOCK],
            ].map(([key, label, weight]) => (
              <div key={String(key)}>
                <label className="form-label" htmlFor={`weight-${key}`}>{String(label)}</label>
                <div className="flex items-center gap-2">
                  <Input
                    id={`weight-${key}`}
                    name={String(key)}
                    type="number"
                    min={0}
                    max={100}
                    required
                    defaultValue={Number(weight)}
                    className="h-9 tabular"
                  />
                  <span className="text-sm font-semibold text-muted">%</span>
                </div>
              </div>
            ))}
            <div className="sm:col-span-2 lg:col-span-4">
              <Button type="submit" variant="primary" size="sm">Save assessment weights</Button>
            </div>
          </form>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Object.entries(assessmentWeightDefaults).map(([key, weight]) => (
              <div key={key} className="rounded-md border border-line p-3">
                <p className="text-xs text-muted">{key === "MID_TERM" ? "Mid-Term" : key === "END_TERM" ? "End-Term" : key === "CAT" ? "CAT" : "Mock"}</p>
                <p className="mt-1 text-sm font-semibold text-ink">{weight}%</p>
              </div>
            ))}
          </div>
        )}
      </Card>
    </>
  );
}
