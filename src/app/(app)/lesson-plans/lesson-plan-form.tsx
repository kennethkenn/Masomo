"use client";

import { useActionState } from "react";
import { AlertTriangle, Save } from "lucide-react";
import { createLessonPlan, type LessonPlanFormState } from "./actions";
import { Alert, Button, Field, Input, Select, Textarea } from "@/components/ui";

export function LessonPlanForm({
  terms,
  classes,
  subjects,
  teachers,
  defaultTermId,
  showTeacherSelect,
}: {
  terms: { id: string; label: string; year: number }[];
  classes: { id: string; name: string }[];
  subjects: { id: string; name: string; code: string }[];
  teachers: { id: string; name: string; roleLabel: string }[];
  defaultTermId: string;
  showTeacherSelect: boolean;
}) {
  const [state, formAction, pending] = useActionState<
    LessonPlanFormState | undefined,
    FormData
  >(createLessonPlan, undefined);

  return (
    <form action={formAction} className="space-y-4 p-5">
      {state?.error ? (
        <Alert tone="danger">
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="size-3.5 shrink-0" /> {state.error}
          </span>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Term" htmlFor="plan-term" required>
          <Select id="plan-term" name="termId" defaultValue={defaultTermId} required>
            {terms.map((term) => (
              <option key={term.id} value={term.id}>
                {term.label} {term.year}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Week" htmlFor="plan-week" required hint="Teaching week in the term (1–14).">
          <Input id="plan-week" name="week" type="number" min={1} max={14} defaultValue={1} required />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Class" htmlFor="plan-class" required>
          <Select id="plan-class" name="classId" required defaultValue="">
            <option value="">Select class</option>
            {classes.map((klass) => (
              <option key={klass.id} value={klass.id}>
                {klass.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Subject" htmlFor="plan-subject" required>
          <Select id="plan-subject" name="subjectId" required defaultValue="">
            <option value="">Select subject</option>
            {subjects.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.name} ({subject.code})
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {showTeacherSelect ? (
        <Field label="Teacher" htmlFor="plan-teacher" required>
          <Select id="plan-teacher" name="teacherId" required defaultValue="">
            <option value="">Select teacher</option>
            {teachers.map((teacher) => (
              <option key={teacher.id} value={teacher.id}>
                {teacher.name} · {teacher.roleLabel}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}

      <Field label="Lesson title / topic" htmlFor="plan-title" required>
        <Input
          id="plan-title"
          name="title"
          required
          placeholder="e.g. Quadratic equations — factorisation"
        />
      </Field>

      <Field label="Learning objectives" htmlFor="plan-objectives" hint="What learners should know or be able to do by the end of the lesson.">
        <Textarea id="plan-objectives" name="objectives" rows={3} />
      </Field>

      <Field label="Learning activities" htmlFor="plan-activities" hint="Teacher and learner activities, group work, assessment.">
        <Textarea id="plan-activities" name="activities" rows={3} />
      </Field>

      <Field label="Resources & materials" htmlFor="plan-resources">
        <Input id="plan-resources" name="resources" placeholder="e.g. Textbook pages, charts, lab apparatus" />
      </Field>

      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          <Save className="size-4" /> {pending ? "Saving…" : "Save lesson plan"}
        </Button>
      </div>
    </form>
  );
}
