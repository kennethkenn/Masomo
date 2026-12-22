"use client";

import { useActionState, useState } from "react";
import { AlertTriangle, CheckCircle2, Save, Users } from "lucide-react";
import { saveAttendance, type AttendanceFormState } from "./actions";
import { Alert, Button, Badge } from "@/components/ui";
import {
  ATTENDANCE_STATUSES,
  ATTENDANCE_STATUS_LABELS,
  type AttendanceStatusValue,
} from "@/lib/domain/attendance";

const STATUS_BUTTON_STYLES: Record<AttendanceStatusValue, string> = {
  PRESENT: "border-emerald-600 bg-emerald-600 text-white",
  ABSENT: "border-red-600 bg-red-600 text-white",
  LATE: "border-amber-500 bg-amber-500 text-white",
  EXCUSED: "border-slate-500 bg-slate-500 text-white",
};

export function AttendanceForm({
  classId,
  className,
  date,
  students,
  initialStatuses,
}: {
  classId: string;
  className: string;
  date: string;
  students: { id: string; admNo: string; firstName: string; lastName: string }[];
  initialStatuses: Record<string, AttendanceStatusValue>;
}) {
  const [state, formAction, pending] = useActionState<
    AttendanceFormState | undefined,
    FormData
  >(saveAttendance, undefined);
  const [statuses, setStatuses] = useState<Record<string, AttendanceStatusValue>>(() => {
    const next: Record<string, AttendanceStatusValue> = {};
    for (const student of students) {
      next[student.id] = initialStatuses[student.id] ?? "PRESENT";
    }
    return next;
  });

  const setAll = (status: AttendanceStatusValue) => {
    const next: Record<string, AttendanceStatusValue> = {};
    for (const student of students) next[student.id] = status;
    setStatuses(next);
  };

  const counts = ATTENDANCE_STATUSES.map((status) => ({
    status,
    count: students.filter((student) => statuses[student.id] === status).length,
  }));

  return (
    <form action={formAction}>
      <input type="hidden" name="classId" value={classId} />
      <input type="hidden" name="date" value={date} />

      {state?.error ? (
        <div className="border-b border-line p-4">
          <Alert tone="danger">
            <span className="inline-flex items-center gap-1.5">
              <AlertTriangle className="size-3.5 shrink-0" /> {state.error}
            </span>
          </Alert>
        </div>
      ) : null}
      {state?.success ? (
        <div className="border-b border-line p-4">
          <Alert tone="success">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="size-3.5 shrink-0" /> {state.success}
            </span>
          </Alert>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          <Users className="size-3.5" />
          <span className="font-semibold text-ink">{className}</span>
          <span>· {students.length} learners</span>
          {counts.map(({ status, count }) => (
            <Badge key={status} tone={status === "PRESENT" ? "success" : status === "ABSENT" ? "danger" : status === "LATE" ? "warning" : "neutral"}>
              {ATTENDANCE_STATUS_LABELS[status]} {count}
            </Badge>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAll("PRESENT")}
            className="rounded-md border border-line px-2.5 py-1 text-[11px] font-semibold text-muted hover:border-brand/40 hover:text-ink"
          >
            All present
          </button>
          <button
            type="button"
            onClick={() => setAll("ABSENT")}
            className="rounded-md border border-line px-2.5 py-1 text-[11px] font-semibold text-muted hover:border-brand/40 hover:text-ink"
          >
            All absent
          </button>
        </div>
      </div>

      <div className="divide-y divide-line">
        {students.map((student) => {
          const current = statuses[student.id] ?? "PRESENT";
          return (
            <div
              key={student.id}
              className="flex flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-5"
            >
              <div className="min-w-0">
                <p className="truncate text-[13px] font-medium text-ink">
                  {student.firstName} {student.lastName}
                </p>
                <p className="font-mono text-[11px] text-muted">{student.admNo}</p>
              </div>
              <input type="hidden" name={`status_${student.id}`} value={current} />
              <div
                className="flex flex-wrap items-center gap-1"
                role="group"
                aria-label={`Attendance status for ${student.firstName} ${student.lastName}`}
              >
                {ATTENDANCE_STATUSES.map((status) => {
                  const selected = current === status;
                  return (
                    <button
                      key={status}
                      type="button"
                      aria-pressed={selected}
                      onClick={() =>
                        setStatuses((previous) => ({ ...previous, [student.id]: status }))
                      }
                      className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        selected
                          ? STATUS_BUTTON_STYLES[status]
                          : "border-line bg-[var(--color-surface)] text-muted hover:border-muted/50 hover:text-ink"
                      }`}
                    >
                      {ATTENDANCE_STATUS_LABELS[status]}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 sm:px-5">
        <p className="text-xs text-muted">
          Saving updates this day&apos;s register and each learner&apos;s attendance totals.
        </p>
        <Button type="submit" disabled={pending}>
          <Save className="size-4" /> {pending ? "Saving…" : "Save attendance"}
        </Button>
      </div>
    </form>
  );
}
