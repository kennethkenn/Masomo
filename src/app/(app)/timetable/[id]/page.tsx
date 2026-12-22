import { Fragment } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AlertTriangle, FileCheck, Plus, Trash2 } from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { can, requireModule, teacherScope } from "@/lib/rbac";
import { TEACHING_PERIODS, WEEKDAYS } from "@/lib/domain/defaults";
import { findSlotClashes } from "@/lib/domain/timetable";
import { Alert, Badge, Button, Card, PageHeader, Select, buttonStyles } from "@/components/ui";
import { PrintButton } from "@/components/print-button";
import { ReportFooter, ReportHeader, ReportSheet } from "@/components/report-document";
import { deleteTimetable, publishTimetable } from "./actions";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const BREAK_AFTER: Record<number, string> = {
  2: "Break",
  5: "Lunch",
};

interface StoredConflict {
  className?: string;
  subjectName?: string;
  teacherName?: string;
  missing?: number;
  reason?: string;
}

function readConflicts(value: unknown): StoredConflict[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is StoredConflict => Boolean(item) && typeof item === "object");
}

function one(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value) || "";
}

export default async function TimetableDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: SearchParams;
}) {
  const user = await requireCapability("timetable.view");
  const school = await requireSchool();
  if (!requireModule(school.modules, "TIMETABLE")) redirect("/forbidden");
  const { id } = await params;
  const q = await searchParams;
  const canManage = can(user.role, "timetable.manage");
  const isTeacher = user.role === "TEACHER";
  const scope = isTeacher && user.staff ? teacherScope(user.staff) : { classIds: [], subjectIds: [] };

  const [timetable, classes, staffMembers] = await Promise.all([
    db.timetable.findFirst({
      where: { id, schoolId: school.id },
      include: {
        term: true,
        lessons: {
          include: {
            class: true,
            subject: true,
            teacher: true,
          },
          orderBy: [{ day: "asc" }, { period: "asc" }],
        },
      },
    }),
    db.schoolClass.findMany({
      where: {
        schoolId: school.id,
        ...(isTeacher && scope.classIds.length ? { id: { in: scope.classIds } } : {}),
      },
      orderBy: [{ level: "asc" }, { name: "asc" }],
    }),
    db.staffMember.findMany({
      where: {
        schoolId: school.id,
        status: "ACTIVE",
        ...(isTeacher ? { id: user.staffId ?? "" } : {}),
      },
      orderBy: { name: "asc" },
    }),
  ]);

  if (!timetable) notFound();

  const requestedClassId = one(q.classId);
  const requestedTeacherId = one(q.teacherId);
  const activeView: "class" | "teacher" = isTeacher || requestedTeacherId ? "teacher" : "class";

  const selectedClassId = isTeacher
    ? scope.classIds.includes(requestedClassId)
      ? requestedClassId
      : ""
    : requestedClassId || classes[0]?.id || "";
  const selectedTeacherId = isTeacher ? (user.staffId ?? "") : requestedTeacherId || staffMembers[0]?.id || "";

  const filteredLessons = timetable.lessons.filter((lesson) => {
    if (isTeacher && lesson.teacherId !== user.staffId) return false;
    if (activeView === "teacher") {
      if (lesson.teacherId !== selectedTeacherId) return false;
      if (selectedClassId && lesson.classId !== selectedClassId) return false;
      return true;
    }
    return selectedClassId ? lesson.classId === selectedClassId : true;
  });

  const selectedClass = classes.find((row) => row.id === selectedClassId);
  const selectedTeacher = staffMembers.find((row) => row.id === selectedTeacherId);
  const clashes = findSlotClashes(timetable.lessons);
  const classClashKeys = new Set(
    clashes.filter((clash) => clash.kind === "class").map((clash) => `${clash.id}|${clash.day}|${clash.period}`),
  );
  const teacherClashKeys = new Set(
    clashes.filter((clash) => clash.kind === "teacher").map((clash) => `${clash.id}|${clash.day}|${clash.period}`),
  );
  const storedConflicts = readConflicts(timetable.conflicts);
  const maxPeriod = timetable.lessons.reduce(
    (highest, lesson) => Math.max(highest, lesson.period + Math.max(1, lesson.length) - 1),
    5,
  );
  const visiblePeriods = TEACHING_PERIODS.filter((period) => period.period <= maxPeriod);
  const heading = isTeacher
    ? selectedClass?.name || "Your week"
    : activeView === "class"
      ? selectedClass?.name || "Class"
      : selectedTeacher?.name || "Teacher";
  const showClassInCell = activeView === "teacher" && !selectedClassId;
  const showTeacherInCell = activeView === "class";
  const viewLabel =
    activeView === "class"
      ? `Class · ${selectedClass?.name ?? "-"}`
      : `Teacher · ${selectedTeacher?.name ?? "-"}`;
  const printTitle =
    activeView === "class"
      ? `Class timetable - ${selectedClass?.name ?? "Class"}`
      : `Teacher timetable - ${selectedTeacher?.name ?? "Teacher"}`;

  return (
    <>
      <div className="no-print">
        <PageHeader
          title={isTeacher ? "Timetable" : `Timetable v${timetable.version}`}
          description={
            isTeacher
              ? `${timetable.term.label} ${timetable.term.year} · ${filteredLessons.length} of your periods`
              : `${timetable.term.label} ${timetable.term.year} · ${filteredLessons.length} periods in this view`
          }
          meta={
            <Badge tone={timetable.status === "PUBLISHED" ? "success" : "neutral"}>
              {timetable.status === "PUBLISHED" ? "Published" : "Draft"}
            </Badge>
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <PrintButton label="Print timetable" variant="secondary" />
              {canManage ? (
                <>
                  {timetable.status === "DRAFT" ? (
                    <form action={publishTimetable}>
                      <input type="hidden" name="id" value={timetable.id} />
                      <Button type="submit" variant="primary">
                        <FileCheck className="size-3.5" /> Publish
                      </Button>
                    </form>
                  ) : null}
                  <form action={deleteTimetable}>
                    <input type="hidden" name="id" value={timetable.id} />
                    <Button type="submit" variant="ghost" className="text-danger hover:text-danger">
                      <Trash2 className="size-3.5" /> Delete
                    </Button>
                  </form>
                  <Link href="/timetable/new" className={buttonStyles("secondary")}>
                    <Plus className="size-3.5" /> New version
                  </Link>
                </>
              ) : null}
            </div>
          }
        />

        {clashes.length ? (
          <div className="mb-4">
            <Alert tone="danger">
              {clashes.filter((clash) => clash.kind === "teacher").length} teacher clashes and{" "}
              {clashes.filter((clash) => clash.kind === "class").length} class clashes. Highlighted
              periods are booked twice. Generate a new version to rebuild a clear week.
            </Alert>
          </div>
        ) : null}

        {storedConflicts.length ? (
          <div className="mb-4">
            <Alert tone="warning">
              <span className="mb-1 flex items-center gap-1.5 font-medium">
                <AlertTriangle className="size-3.5" />
                {storedConflicts.reduce((sum, conflict) => sum + (conflict.missing ?? 0), 0)} periods could not be placed
              </span>
              <ul className="mt-1 space-y-0.5">
                {storedConflicts.slice(0, 6).map((conflict, index) => (
                  <li key={`${conflict.className}-${conflict.subjectName}-${index}`}>
                    {conflict.className} · {conflict.subjectName}
                    {conflict.teacherName ? ` · ${conflict.teacherName}` : ""} - {conflict.reason}
                  </li>
                ))}
                {storedConflicts.length > 6 ? <li>And {storedConflicts.length - 6} more.</li> : null}
              </ul>
            </Alert>
          </div>
        ) : null}

        <form
          method="get"
          className={`mb-4 flex flex-wrap items-end gap-2 ${isTeacher && classes.length < 2 ? "hidden" : ""}`}
        >
          {isTeacher ? null : (
            <div className="flex items-center rounded-md border border-line bg-canvas p-0.5">
              <Link
                href={`/timetable/${timetable.id}?classId=${selectedClassId}`}
                className={`rounded px-3 py-1.5 text-xs font-medium ${activeView === "class" ? "bg-[var(--color-surface)] text-ink" : "text-muted hover:text-ink"
                  }`}
              >
                By class
              </Link>
              <Link
                href={`/timetable/${timetable.id}?teacherId=${selectedTeacherId}`}
                className={`rounded px-3 py-1.5 text-xs font-medium ${activeView === "teacher" ? "bg-[var(--color-surface)] text-ink" : "text-muted hover:text-ink"
                  }`}
              >
                By teacher
              </Link>
            </div>
          )}

          {activeView === "class" ? (
            <Select name="classId" defaultValue={selectedClassId} aria-label="Class" className="w-auto min-w-40">
              {classes.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </Select>
          ) : (
            <>
              {isTeacher ? null : (
                <Select name="teacherId" defaultValue={selectedTeacherId} aria-label="Teacher" className="w-auto min-w-44">
                  {staffMembers.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.name}
                    </option>
                  ))}
                </Select>
              )}
              {isTeacher && classes.length > 1 ? (
                <Select name="classId" defaultValue={selectedClassId} aria-label="Class" className="w-auto min-w-40">
                  <option value="">All my classes</option>
                  {classes.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.name}
                    </option>
                  ))}
                </Select>
              ) : null}
            </>
          )}

          {isTeacher && classes.length < 2 ? null : (
            <button type="submit" className={buttonStyles("secondary", "sm")}>
              Show
            </button>
          )}
        </form>

        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <span className="text-sm font-semibold text-ink">{heading}</span>
            <span className="text-xs text-muted">
              {activeView === "class" ? "Subject and teacher" : "Subject and class"}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-line bg-canvas/50">
                  <th className="w-24 border-r border-line p-2 text-center text-[11px] font-semibold uppercase tracking-wide text-muted">
                    Period
                  </th>
                  {WEEKDAYS.map((dayName) => (
                    <th key={dayName} className="min-w-[128px] border-r border-line p-2 text-xs font-semibold text-ink last:border-r-0">
                      {dayName}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visiblePeriods.map((periodInfo) => {
                  const breakLabel = BREAK_AFTER[periodInfo.period];
                  const nextVisible = visiblePeriods.some((period) => period.period === periodInfo.period + 1);
                  return (
                    <Fragment key={periodInfo.period}>
                      <tr className="border-b border-line">
                        <td className="border-r border-line bg-canvas/30 px-2 py-2 text-center">
                          <div className="text-xs font-semibold text-ink">{periodInfo.label}</div>
                          <div className="tabular text-[11px] text-muted">{periodInfo.start}</div>
                        </td>
                        {WEEKDAYS.map((_, dayIndex) => {
                          const lessonsHere = filteredLessons.filter(
                            (lesson) =>
                              lesson.day === dayIndex &&
                              periodInfo.period >= lesson.period &&
                              periodInfo.period < lesson.period + Math.max(1, lesson.length),
                          );
                          const clashing = lessonsHere.some(
                            (lesson) =>
                              classClashKeys.has(`${lesson.classId}|${dayIndex}|${periodInfo.period}`) ||
                              teacherClashKeys.has(`${lesson.teacherId}|${dayIndex}|${periodInfo.period}`),
                          );
                          return (
                            <td key={dayIndex} className="h-16 border-r border-line p-1 align-top last:border-r-0">
                              {lessonsHere.length ? (
                                <div className="space-y-1">
                                  {lessonsHere.map((lesson) => (
                                    <div
                                      key={lesson.id}
                                      title={lesson.room ? lesson.room : undefined}
                                      className={`rounded-md px-2 py-1.5 ${clashing ? "ring-1 ring-danger" : ""}`}
                                      style={{
                                        backgroundColor: lesson.subject.colorBg || "#E8F0EC",
                                        color: lesson.subject.colorFg || "#1E4D40",
                                      }}
                                    >
                                      <p className="text-xs font-semibold leading-tight">{lesson.subject.name}</p>
                                      {showTeacherInCell ? (
                                        <p className="mt-0.5 truncate text-[11px] opacity-80">{lesson.teacher.name}</p>
                                      ) : null}
                                      {showClassInCell ? (
                                        <p className="mt-0.5 truncate text-[11px] opacity-80">{lesson.class.name}</p>
                                      ) : null}
                                    </div>
                                  ))}
                                </div>
                              ) : null}
                            </td>
                          );
                        })}
                      </tr>
                      {breakLabel && nextVisible ? (
                        <tr className="border-b border-line bg-canvas/40">
                          <td colSpan={6} className="px-3 py-1 text-center text-[11px] font-medium uppercase tracking-wide text-muted">
                            {breakLabel}
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <div className="print-only">
        <div className="sheet-wrap">
          <ReportSheet orientation="landscape">
            <ReportHeader
              school={school}
              title={printTitle}
              subtitle={`${timetable.term.label} ${timetable.term.year} · Version ${timetable.version}`}
              details={[
                { label: "Term", value: `${timetable.term.label} ${timetable.term.year}` },
                { label: "View", value: viewLabel },
                { label: "Status", value: timetable.status === "PUBLISHED" ? "Published" : "Draft" },
                { label: "Lessons", value: String(filteredLessons.length) },
              ]}
            />

            {filteredLessons.length ? (
              <table className="doc-table doc-timetable">
                <thead>
                  <tr>
                    <th style={{ width: "13mm" }}>Period</th>
                    {WEEKDAYS.map((dayName) => (
                      <th key={dayName}>{dayName}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visiblePeriods.map((periodInfo) => {
                    const breakLabel = BREAK_AFTER[periodInfo.period];
                    const nextVisible = visiblePeriods.some(
                      (period) => period.period === periodInfo.period + 1,
                    );
                    return (
                      <Fragment key={periodInfo.period}>
                        <tr>
                          <td className="doc-period">
                            <strong>{periodInfo.label}</strong>
                            <span>
                              {periodInfo.start}–{periodInfo.end}
                            </span>
                          </td>
                          {WEEKDAYS.map((_, dayIndex) => {
                            const lessonsHere = filteredLessons.filter(
                              (lesson) =>
                                lesson.day === dayIndex &&
                                periodInfo.period >= lesson.period &&
                                periodInfo.period <
                                lesson.period + Math.max(1, lesson.length),
                            );
                            return (
                              <td key={dayIndex}>
                                {lessonsHere.map((lesson) => (
                                  <div
                                    key={lesson.id}
                                    className="doc-lesson"
                                    style={{
                                      backgroundColor: lesson.subject.colorBg || "#f3f4f6",
                                      color: lesson.subject.colorFg || "#111827",
                                    }}
                                  >
                                    <strong>{lesson.subject.name}</strong>
                                    {showTeacherInCell ? <span>{lesson.teacher.name}</span> : null}
                                    {showClassInCell ? <span>{lesson.class.name}</span> : null}
                                    {lesson.room ? <span>{lesson.room}</span> : null}
                                  </div>
                                ))}
                              </td>
                            );
                          })}
                        </tr>
                        {breakLabel && nextVisible ? (
                          <tr className="doc-break">
                            <td colSpan={6}>{breakLabel}</td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <p className="doc-empty">No lessons scheduled for this view.</p>
            )}

            <p className="doc-note">
              {activeView === "class"
                ? "Subject, teacher and room allocations for the selected class."
                : "Teaching schedule for the selected teacher, grouped by period and day."}
            </p>
            <ReportFooter schoolName={school.name} />
          </ReportSheet>
        </div>
      </div>
    </>
  );
}
