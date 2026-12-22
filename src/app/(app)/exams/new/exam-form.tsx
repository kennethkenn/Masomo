"use client";

import { useActionState } from "react";
import { AlertTriangle, Plus, Save } from "lucide-react";
import { createExam, type ExamFormState } from "./actions";
import { Alert, Button, Field, Input, Select } from "@/components/ui";

export function ExamForm({
  mode,
  terms,
  subjects,
}: {
  mode: "create";
  terms: { id: string; label: string; year: number; status: string; isActive: boolean }[];
  subjects: { id: string; name: string; code: string }[];
}) {
  const [state, formAction, pending] = useActionState<ExamFormState | undefined, FormData>(
    createExam,
    undefined,
  );

  const defaultTermId = terms.find((t) => t.isActive)?.id ?? terms[0]?.id ?? "";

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

      <fieldset className="space-y-4">
        <legend className="mb-2 text-xs font-bold uppercase text-muted">
          Exam Details
        </legend>
        <Field label="Exam name" htmlFor="name" required hint="e.g. End-Term 1 Assessment">
          <Input id="name" name="name" defaultValue="" maxLength={120} required placeholder="End of Term 1" />
        </Field>
        <Field label="Assessment type" htmlFor="type" required>
          <Select id="type" name="type" defaultValue="End-Term">
            <option value="End-Term">End-Term Examination</option>
            <option value="Mid-Term">Mid-Term Assessment</option>
            <option value="CAT">Continuous Assessment Test (CAT)</option>
            <option value="Mock">Mock Examination</option>
            <option value="Entry">Entry Exam</option>
          </Select>
        </Field>
        <Field label="Academic term" htmlFor="termId" required hint="The term this exam belongs to.">
          <Select id="termId" name="termId" defaultValue={defaultTermId} required>
            <option value="">Select a term</option>
            {terms.map((term) => (
              <option key={term.id} value={term.id} disabled={term.status === "CLOSED"}>
                {term.label} {term.year}
                {term.isActive ? " (active term)" : ""}
                {term.status === "CLOSED" ? " (closed)" : ""}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Max marks per subject" htmlFor="maxMarks" required hint="Highest score achievable.">
            <Input id="maxMarks" name="maxMarks" type="number" min="1" max="1000" defaultValue="100" required />
          </Field>
          <Field label="Initial status" htmlFor="status" required hint="Open allows immediate mark entry.">
            <Select id="status" name="status" defaultValue="OPEN">
              <option value="DRAFT">Draft (preparatory)</option>
              <option value="OPEN">Open (accepting marks)</option>
              <option value="LOCKED">Locked (under review)</option>
              <option value="PUBLISHED">Published (final results)</option>
            </Select>
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Opens on (optional)" htmlFor="opens" hint="Leave blank to open immediately.">
            <Input id="opens" name="opens" type="date" />
          </Field>
          <Field label="Closes on (optional)" htmlFor="closes" hint="Deadline for entering marks.">
            <Input id="closes" name="closes" type="date" />
          </Field>
        </div>
      </fieldset>

      <div className="flex items-center gap-3 pt-2">
        <Button type="submit" disabled={pending}>
          <Save className="size-4" /> {pending ? "Creating exam…" : "Create exam"}
        </Button>
      </div>
    </form>
  );
}
