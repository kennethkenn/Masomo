"use client";

import { useActionState } from "react";
import { AlertTriangle, Plus, Save } from "lucide-react";
import { createStaff, updateStaff, type StaffFormState } from "./actions";
import { Alert, Button, Field, Input, Select } from "@/components/ui";
import { ROLE_LABELS, ROLE_ORDER } from "@/lib/rbac";
import { STAFF_STATUSES, STAFF_STATUS_LABELS } from "@/lib/domain/staff";
import { dateInputValue } from "@/lib/domain/format";

export interface StaffDefaults {
  id?: string;
  name?: string;
  initials?: string;
  tsc?: string;
  role?: string;
  status?: string;
  maxPerDay?: number;
  phone?: string;
  email?: string;
  joinedAt?: string;
}

export function StaffForm({
  mode,
  member,
}: {
  mode: "create" | "edit";
  member?: StaffDefaults;
}) {
  const [state, formAction, pending] = useActionState<StaffFormState | undefined, FormData>(
    mode === "create" ? createStaff : updateStaff,
    undefined,
  );
  const key = member?.id ?? "new";

  return (
    <form action={formAction} className="space-y-5">
      {member?.id ? <input type="hidden" name="id" value={member.id} /> : null}

      {state?.error ? (
        <Alert tone="danger">
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="size-3.5 shrink-0" />
            {state.error}
          </span>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-[1.5fr_0.5fr]">
        <Field label="Full name" htmlFor={`name-${key}`} required>
          <Input id={`name-${key}`} name="name" defaultValue={member?.name ?? ""} maxLength={120} required />
        </Field>
        <Field label="Initials" htmlFor={`initials-${key}`} hint="Auto if blank.">
          <Input
            id={`initials-${key}`}
            name="initials"
            defaultValue={member?.initials ?? ""}
            maxLength={4}
            className="uppercase"
          />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Role" htmlFor={`role-${key}`} required>
          <Select id={`role-${key}`} name="role" defaultValue={member?.role ?? "TEACHER"}>
            {ROLE_ORDER.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Status" htmlFor={`status-${key}`} required>
          <Select id={`status-${key}`} name="status" defaultValue={member?.status ?? "ACTIVE"}>
            {STAFF_STATUSES.map((status) => (
              <option key={status} value={status}>
                {STAFF_STATUS_LABELS[status]}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="TSC number" htmlFor={`tsc-${key}`} hint="Teachers Service Commission number.">
          <Input id={`tsc-${key}`} name="tsc" defaultValue={member?.tsc ?? ""} maxLength={40} />
        </Field>
        <Field label="Max periods per day" htmlFor={`maxPerDay-${key}`} hint="Used by the timetable generator.">
          <Input
            id={`maxPerDay-${key}`}
            name="maxPerDay"
            type="number"
            min={0}
            max={12}
            defaultValue={member?.maxPerDay ?? 6}
          />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Phone" htmlFor={`phone-${key}`}>
          <Input id={`phone-${key}`} name="phone" defaultValue={member?.phone ?? ""} maxLength={40} />
        </Field>
        <Field label="Email" htmlFor={`email-${key}`}>
          <Input id={`email-${key}`} name="email" type="email" defaultValue={member?.email ?? ""} maxLength={120} />
        </Field>
      </div>

      <Field label="Joined on" htmlFor={`joinedAt-${key}`}>
        <Input
          id={`joinedAt-${key}`}
          name="joinedAt"
          type="date"
          defaultValue={dateInputValue(member?.joinedAt)}
        />
      </Field>

      <Button type="submit" disabled={pending}>
        {mode === "create" ? <Plus className="size-4" /> : <Save className="size-4" />}
        {pending ? "Saving…" : mode === "create" ? "Add staff member" : "Save changes"}
      </Button>
    </form>
  );
}
