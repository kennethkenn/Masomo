"use client";

import { useActionState } from "react";
import { AlertTriangle, Plus, Save } from "lucide-react";
import { createSubject, updateSubject, type AcademicFormState } from "./actions";
import { Alert, Button, Field, Input, Select } from "@/components/ui";
import { SUBJECT_PALETTES, paletteForColors } from "@/lib/domain/academic";

export interface SubjectDefaults {
  id?: string;
  code?: string;
  name?: string;
  core?: boolean;
  colorBg?: string;
  colorFg?: string;
}

export function SubjectForm({
  mode,
  subject,
}: {
  mode: "create" | "edit";
  subject?: SubjectDefaults;
}) {
  const [state, formAction, pending] = useActionState<AcademicFormState | undefined, FormData>(
    mode === "create" ? createSubject : updateSubject,
    undefined,
  );

  const palette = paletteForColors(subject?.colorBg ?? "", subject?.colorFg ?? "");

  return (
    <form action={formAction} className="space-y-4">
      {subject?.id ? <input type="hidden" name="id" value={subject.id} /> : null}

      {state?.error ? (
        <Alert tone="danger">
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="size-3.5 shrink-0" />
            {state.error}
          </span>
        </Alert>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-[0.6fr_1.4fr]">
        <Field label="Code" htmlFor={`code-${subject?.id ?? "new"}`} required hint="e.g. MAT">
          <Input
            id={`code-${subject?.id ?? "new"}`}
            name="code"
            defaultValue={subject?.code ?? ""}
            placeholder="MAT"
            maxLength={12}
            required
            autoComplete="off"
          />
        </Field>
        <Field label="Subject name" htmlFor={`name-${subject?.id ?? "new"}`} required>
          <Input
            id={`name-${subject?.id ?? "new"}`}
            name="name"
            defaultValue={subject?.name ?? ""}
            placeholder="Mathematics"
            maxLength={80}
            required
          />
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Colour" htmlFor={`palette-${subject?.id ?? "new"}`}>
          <Select
            id={`palette-${subject?.id ?? "new"}`}
            name="palette"
            defaultValue={palette.key}
          >
            {SUBJECT_PALETTES.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label}
              </option>
            ))}
          </Select>
        </Field>
        <label className="flex items-end gap-2 pb-2.5 text-sm font-medium text-ink">
          <input
            type="checkbox"
            name="core"
            defaultChecked={subject?.core ?? false}
            className="size-4 rounded border-line accent-[var(--brand)]"
          />
          Core subject
        </label>
      </div>

      <Button type="submit" size="sm" disabled={pending}>
        {mode === "create" ? <Plus className="size-3.5" /> : <Save className="size-3.5" />}
        {pending ? "Saving…" : mode === "create" ? "Add subject" : "Save subject"}
      </Button>
    </form>
  );
}
