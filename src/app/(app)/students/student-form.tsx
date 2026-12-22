"use client";

import { useActionState } from "react";
import { AlertTriangle, Plus, Save } from "lucide-react";
import { createStudent, updateStudent, type StudentFormState } from "./actions";
import { Alert, Button, Field, Input, Select } from "@/components/ui";
import { RELATIONSHIPS } from "@/lib/domain/students";

export interface StudentDefaults {
  id?: string;
  admNo?: string;
  firstName?: string;
  lastName?: string;
  gender?: "FEMALE" | "MALE";
  classId?: string | null;
  upi?: string;
  guardianName?: string;
  guardianPhone?: string;
  relation?: string;
  boarding?: "DAY" | "BOARDER";
}

export function StudentForm({
  mode,
  student,
  classes,
  defaultAdmNo,
}: {
  mode: "create" | "edit";
  student?: StudentDefaults;
  classes: { id: string; name: string }[];
  defaultAdmNo?: string;
}) {
  const [state, formAction, pending] = useActionState<StudentFormState | undefined, FormData>(
    mode === "create" ? createStudent : updateStudent,
    undefined,
  );
  const key = student?.id ?? "new";

  return (
    <form action={formAction} className="space-y-6">
      {student?.id ? <input type="hidden" name="id" value={student.id} /> : null}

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
          Learner
        </legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="First name" htmlFor={`firstName-${key}`} required>
            <Input
              id={`firstName-${key}`}
              name="firstName"
              defaultValue={student?.firstName ?? ""}
              maxLength={60}
              required
            />
          </Field>
          <Field label="Last name" htmlFor={`lastName-${key}`} required>
            <Input
              id={`lastName-${key}`}
              name="lastName"
              defaultValue={student?.lastName ?? ""}
              maxLength={60}
              required
            />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Gender" htmlFor={`gender-${key}`} required>
            <Select id={`gender-${key}`} name="gender" defaultValue={student?.gender ?? "FEMALE"}>
              <option value="FEMALE">Female</option>
              <option value="MALE">Male</option>
            </Select>
          </Field>
          <Field label="Boarding" htmlFor={`boarding-${key}`} required>
            <Select
              id={`boarding-${key}`}
              name="boarding"
              defaultValue={student?.boarding ?? "DAY"}
            >
              <option value="DAY">Day scholar</option>
              <option value="BOARDER">Boarder</option>
            </Select>
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Admission number"
            htmlFor={`admNo-${key}`}
            hint={mode === "create" ? "Leave blank to generate automatically." : undefined}
          >
            <Input
              id={`admNo-${key}`}
              name="admNo"
              defaultValue={student?.admNo ?? defaultAdmNo ?? ""}
              placeholder="ADM-2026-001"
              maxLength={30}
              autoComplete="off"
            />
          </Field>
          <Field label="UPI number" htmlFor={`upi-${key}`} hint="Unique personal identifier, if issued.">
            <Input id={`upi-${key}`} name="upi" defaultValue={student?.upi ?? ""} maxLength={40} />
          </Field>
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-2 text-xs font-bold uppercase text-muted">
          Placement & guardian
        </legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Class" htmlFor={`classId-${key}`} hint="Optional until placement is confirmed.">
            <Select id={`classId-${key}`} name="classId" defaultValue={student?.classId ?? ""}>
              <option value="">Unassigned</option>
              {classes.map((klass) => (
                <option key={klass.id} value={klass.id}>
                  {klass.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Relationship" htmlFor={`relation-${key}`}>
            <Select id={`relation-${key}`} name="relation" defaultValue={student?.relation ?? "Guardian"}>
              {RELATIONSHIPS.map((relation) => (
                <option key={relation} value={relation}>
                  {relation}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Guardian name" htmlFor={`guardianName-${key}`}>
            <Input
              id={`guardianName-${key}`}
              name="guardianName"
              defaultValue={student?.guardianName ?? ""}
              maxLength={120}
            />
          </Field>
          <Field label="Guardian phone" htmlFor={`guardianPhone-${key}`}>
            <Input
              id={`guardianPhone-${key}`}
              name="guardianPhone"
              defaultValue={student?.guardianPhone ?? ""}
              placeholder="+254 7xx xxx xxx"
              maxLength={40}
            />
          </Field>
        </div>
      </fieldset>

      <div className="flex items-center gap-2">
        <Button type="submit" disabled={pending}>
          {mode === "create" ? <Plus className="size-4" /> : <Save className="size-4" />}
          {pending ? "Saving…" : mode === "create" ? "Admit learner" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
