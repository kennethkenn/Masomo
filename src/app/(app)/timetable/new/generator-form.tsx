"use client";

import { useActionState } from "react";
import { AlertTriangle, Sparkles } from "lucide-react";
import { generateTimetable, type TimetableFormState } from "./actions";
import { Alert, Button, Field, Select } from "@/components/ui";

export function TimetableGeneratorForm({
  terms,
  classesCount,
  subjectsCount,
  staffCount,
}: {
  terms: { id: string; label: string; year: number; status: string; isActive: boolean }[];
  classesCount: number;
  subjectsCount: number;
  staffCount: number;
}) {
  const [state, formAction, pending] = useActionState<TimetableFormState | undefined, FormData>(
    generateTimetable,
    undefined,
  );

  const defaultTermId = terms.find((t) => t.isActive)?.id ?? terms[0]?.id ?? "";
  const canGenerate = classesCount > 0 && subjectsCount > 0 && staffCount > 0 && terms.length > 0;

  return (
    <form action={formAction} className="space-y-6">
      {state?.error ? (
        <Alert tone="danger">
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="size-3.5 shrink-0" />
            {state.error}
          </span>
        </Alert>
      ) : null}

      <fieldset className="space-y-5">
        <legend className="mb-2 text-xs font-bold uppercase text-muted">
          Timetable Parameters
        </legend>

        <Field label="Academic term" htmlFor="termId" required hint="Choose which term this timetable is created for.">
          <Select id="termId" name="termId" defaultValue={defaultTermId} required>
            {terms.map((term) => (
              <option key={term.id} value={term.id} disabled={term.status === "CLOSED"}>
                {term.label} {term.year}
                {term.isActive ? " (Active Term)" : ""}
                {term.status === "CLOSED" ? " (Closed)" : ""}
              </option>
            ))}
          </Select>
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Periods per day"
            htmlFor="periodsPerDay"
            required
            hint="Kenya standard is 9 periods (08:00 - 16:00)"
          >
            <Select id="periodsPerDay" name="periodsPerDay" defaultValue="9">
              <option value="9">9 periods (Full day: 08:00 - 16:00)</option>
              <option value="8">8 periods (08:00 - 15:20)</option>
              <option value="7">7 periods (08:00 - 14:40)</option>
              <option value="6">6 periods (Half day: 08:00 - 12:20)</option>
            </Select>
          </Field>

          <Field
            label="Double periods"
            htmlFor="doubleBlocks"
            hint="One double is placed when a subject needs four or more periods. A class and a teacher still occupy only one room at a time."
          >
            <label className="flex items-center gap-2 pt-2 text-[13px] text-ink">
              <input
                id="doubleBlocks"
                name="doubleBlocks"
                type="checkbox"
                className="size-4 rounded border-line accent-[var(--brand)]"
              />
              Allow one double lesson per subject
            </label>
          </Field>
        </div>
      </fieldset>

      {!canGenerate ? (
        <Alert tone="warning">
          Please make sure your school has at least 1 term, 1 class, 1 subject, and 1 staff member before generating.
        </Alert>
      ) : null}

      <div className="flex items-center gap-3 pt-2">
        <Button type="submit" disabled={pending || !canGenerate}>
          <Sparkles className="size-4" />
          {pending ? "Generating conflict-free schedule…" : "Generate timetable"}
        </Button>
      </div>
    </form>
  );
}

