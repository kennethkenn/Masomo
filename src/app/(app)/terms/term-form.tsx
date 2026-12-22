"use client";

import { useActionState } from "react";
import { AlertTriangle, CalendarPlus, Save } from "lucide-react";
import { createTerm, updateTerm, type TermFormState } from "./actions";
import { Alert, Button, Field, Input } from "@/components/ui";
import { dateInputValue } from "@/lib/domain/format";

export interface TermDefaults {
  id?: string;
  label?: string;
  year?: number;
  opens?: string;
  closes?: string;
  nextTermStarts?: string | null;
}

export function TermForm({
  mode,
  term,
  defaultYear,
}: {
  mode: "create" | "edit";
  term?: TermDefaults;
  defaultYear?: number;
}) {
  const [state, formAction, pending] = useActionState<TermFormState | undefined, FormData>(
    mode === "create" ? createTerm : updateTerm,
    undefined,
  );

  return (
    <form action={formAction} className="space-y-5">
      {term?.id ? <input type="hidden" name="id" value={term.id} /> : null}

      {state?.error ? (
        <Alert tone="danger" title="Could not save the term">
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="size-3.5 shrink-0" />
            {state.error}
          </span>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-[1.6fr_0.8fr]">
        <Field label="Term label" htmlFor="label" required hint="For example: Term 1, Term 2, Term 3.">
          <Input
            id="label"
            name="label"
            defaultValue={term?.label ?? ""}
            placeholder="Term 1"
            maxLength={40}
            required
            autoComplete="off"
          />
        </Field>
        <Field label="Year" htmlFor="year" required>
          <Input
            id="year"
            name="year"
            type="number"
            min={2000}
            max={2100}
            defaultValue={term?.year ?? defaultYear ?? new Date().getFullYear()}
            required
          />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Opens" htmlFor="opens" required>
          <Input
            id="opens"
            name="opens"
            type="date"
            defaultValue={dateInputValue(term?.opens)}
            required
          />
        </Field>
        <Field label="Closes" htmlFor="closes" required>
          <Input
            id="closes"
            name="closes"
            type="date"
            defaultValue={dateInputValue(term?.closes)}
            required
          />
        </Field>
      </div>

      <Field
        label="Next term starts"
        htmlFor="nextTermStarts"
        hint="Optional. Used on reports and fee notices to show the next opening date."
      >
        <Input
          id="nextTermStarts"
          name="nextTermStarts"
          type="date"
          defaultValue={dateInputValue(term?.nextTermStarts)}
        />
      </Field>

      <div className="rounded-md border border-line bg-canvas/60 px-4 py-3 text-xs leading-5 text-muted">
        The term status follows the dates: <strong className="text-ink">Upcoming</strong> before the
        opening date, <strong className="text-ink">Active</strong> from the opening date through the
        closing date, and <strong className="text-ink">Closed</strong> after the closing date. Terms
        cannot overlap; dates are checked when saving. Marking a term as the current term is a
        separate action.
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button type="submit" disabled={pending}>
          {mode === "create" ? (
            <>
              <CalendarPlus className="size-4" />
              {pending ? "Saving…" : "Create term"}
            </>
          ) : (
            <>
              <Save className="size-4" />
              {pending ? "Saving…" : "Save changes"}
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
