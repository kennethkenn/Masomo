"use client";

import { useActionState } from "react";
import { AlertTriangle, Plus, Save } from "lucide-react";
import { createClass, updateClass, type AcademicFormState } from "./actions";
import { Alert, Button, Field, Input, Select } from "@/components/ui";
import { CLASS_LEVELS } from "@/lib/domain/academic";

export interface ClassDefaults {
  id?: string;
  level?: string;
  stream?: string;
  room?: string;
  capacity?: number;
  classTeacherId?: string | null;
}

export function ClassForm({
  mode,
  klass,
  teachers,
}: {
  mode: "create" | "edit";
  klass?: ClassDefaults;
  teachers: { id: string; name: string }[];
}) {
  const [state, formAction, pending] = useActionState<AcademicFormState | undefined, FormData>(
    mode === "create" ? createClass : updateClass,
    undefined,
  );

  return (
    <form action={formAction} className="space-y-4">
      {klass?.id ? <input type="hidden" name="id" value={klass.id} /> : null}

      {state?.error ? (
        <Alert tone="danger">
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="size-3.5 shrink-0" />
            {state.error}
          </span>
        </Alert>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Level" htmlFor={`level-${klass?.id ?? "new"}`} required>
          <Select
            id={`level-${klass?.id ?? "new"}`}
            name="level"
            defaultValue={klass?.level ?? "Form 1"}
          >
            {CLASS_LEVELS.map((level) => (
              <option key={level} value={level}>
                {level}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Stream"
          htmlFor={`stream-${klass?.id ?? "new"}`}
          hint="Optional, e.g. East, Blue."
        >
          <Input
            id={`stream-${klass?.id ?? "new"}`}
            name="stream"
            defaultValue={klass?.stream ?? ""}
            placeholder="East"
            maxLength={30}
          />
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Room" htmlFor={`room-${klass?.id ?? "new"}`}>
          <Input
            id={`room-${klass?.id ?? "new"}`}
            name="room"
            defaultValue={klass?.room ?? ""}
            placeholder="Block A · 12"
            maxLength={30}
          />
        </Field>
        <Field label="Capacity" htmlFor={`capacity-${klass?.id ?? "new"}`} required>
          <Input
            id={`capacity-${klass?.id ?? "new"}`}
            name="capacity"
            type="number"
            min={1}
            max={200}
            defaultValue={klass?.capacity ?? 40}
            required
          />
        </Field>
      </div>

      <Field
        label="Class teacher"
        htmlFor={`teacher-${klass?.id ?? "new"}`}
        hint="Optional. Teachers are added under Staff."
      >
        <Select
          id={`teacher-${klass?.id ?? "new"}`}
          name="classTeacherId"
          defaultValue={klass?.classTeacherId ?? ""}
        >
          <option value="">No class teacher</option>
          {teachers.map((teacher) => (
            <option key={teacher.id} value={teacher.id}>
              {teacher.name}
            </option>
          ))}
        </Select>
      </Field>

      <Button type="submit" size="sm" disabled={pending}>
        {mode === "create" ? <Plus className="size-3.5" /> : <Save className="size-3.5" />}
        {pending ? "Saving…" : mode === "create" ? "Add class" : "Save class"}
      </Button>
    </form>
  );
}
