"use client";

import { useActionState } from "react";
import { AlertTriangle, Save } from "lucide-react";
import { createDisciplineRecord, type DisciplineFormState } from "./actions";
import { Alert, Button, Field, Input, Select, Textarea } from "@/components/ui";
import {
  DISCIPLINE_CATEGORIES,
  DISCIPLINE_SEVERITIES,
  DISCIPLINE_SEVERITY_LABELS,
} from "@/lib/domain/operations";

export function DisciplineForm({
  students,
  today,
}: {
  students: { id: string; admNo: string; firstName: string; lastName: string; className: string }[];
  today: string;
}) {
  const [state, formAction, pending] = useActionState<
    DisciplineFormState | undefined,
    FormData
  >(createDisciplineRecord, undefined);

  return (
    <form action={formAction} className="space-y-4 p-5">
      {state?.error ? (
        <Alert tone="danger">
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="size-3.5 shrink-0" /> {state.error}
          </span>
        </Alert>
      ) : null}

      <Field label="Learner" htmlFor="discipline-student" required>
        <Select id="discipline-student" name="studentId" required defaultValue="">
          <option value="">Select learner</option>
          {students.map((student) => (
            <option key={student.id} value={student.id}>
              {student.firstName} {student.lastName} · {student.admNo} · {student.className}
            </option>
          ))}
        </Select>
      </Field>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Incident date" htmlFor="discipline-date" required>
          <Input id="discipline-date" name="incidentDate" type="date" max={today} defaultValue={today} required />
        </Field>
        <Field label="Category" htmlFor="discipline-category" required>
          <Select id="discipline-category" name="category" required defaultValue="Minor misconduct">
            {DISCIPLINE_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Severity" htmlFor="discipline-severity" required>
          <Select id="discipline-severity" name="severity" required defaultValue="MINOR">
            {DISCIPLINE_SEVERITIES.map((severity) => (
              <option key={severity} value={severity}>
                {DISCIPLINE_SEVERITY_LABELS[severity]}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <Field label="What happened?" htmlFor="discipline-description" required>
        <Textarea
          id="discipline-description"
          name="description"
          rows={3}
          required
          placeholder="Describe the incident factually, including time and location where possible."
        />
      </Field>

      <Field label="Action taken" htmlFor="discipline-action" hint="Optional: guidance, detention, guardian contact or referral.">
        <Textarea
          id="discipline-action"
          name="actionTaken"
          rows={2}
          placeholder="e.g. Counselled by class teacher; guardian informed by phone."
        />
      </Field>

      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          <Save className="size-4" /> {pending ? "Saving…" : "Record incident"}
        </Button>
      </div>
    </form>
  );
}
