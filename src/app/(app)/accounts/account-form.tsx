"use client";

import { useActionState } from "react";
import { AlertTriangle, CheckCircle2, Plus, Save } from "lucide-react";
import { createAccount, updateAccount, type AccountFormState } from "./actions";
import { Alert, Button, Field, Input, Select } from "@/components/ui";
import { ROLE_LABELS, ROLE_ORDER } from "@/lib/rbac";

export interface AccountDefaults {
  id?: string;
  name?: string;
  email?: string;
  role?: string;
  status?: string;
  staffId?: string | null;
}

export function AccountForm({
  mode,
  account,
  staffOptions,
}: {
  mode: "create" | "edit";
  account?: AccountDefaults;
  staffOptions: { id: string; name: string }[];
}) {
  const [state, formAction, pending] = useActionState<AccountFormState | undefined, FormData>(
    mode === "create" ? createAccount : updateAccount,
    undefined,
  );
  const key = account?.id ?? "new";

  return (
    <form action={formAction} className="space-y-5">
      {account?.id ? <input type="hidden" name="id" value={account.id} /> : null}

      {state?.error ? (
        <Alert tone="danger">
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="size-3.5 shrink-0" />
            {state.error}
          </span>
        </Alert>
      ) : null}
      {state?.success ? (
        <Alert tone="success">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="size-3.5 shrink-0" />
            {state.success}
          </span>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" htmlFor={`name-${key}`} required>
          <Input id={`name-${key}`} name="name" defaultValue={account?.name ?? ""} maxLength={120} required />
        </Field>
        <Field label="Email" htmlFor={`email-${key}`} required hint="Used to sign in.">
          <Input
            id={`email-${key}`}
            name="email"
            type="email"
            defaultValue={account?.email ?? ""}
            maxLength={120}
            required
            autoComplete="off"
          />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Role" htmlFor={`role-${key}`} required>
          <Select id={`role-${key}`} name="role" defaultValue={account?.role ?? "TEACHER"}>
            {ROLE_ORDER.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </Select>
        </Field>
        {mode === "edit" ? (
          <Field label="Status" htmlFor={`status-${key}`} required>
            <Select id={`status-${key}`} name="status" defaultValue={account?.status ?? "ACTIVE"}>
              <option value="ACTIVE">Active</option>
              <option value="SUSPENDED">Suspended</option>
            </Select>
          </Field>
        ) : null}
      </div>

      <Field
        label="Linked staff record"
        htmlFor={`staffId-${key}`}
        hint="Optional. Links the login to employment details and teaching assignments."
      >
        <Select id={`staffId-${key}`} name="staffId" defaultValue={account?.staffId ?? ""}>
          <option value="">No staff record</option>
          {staffOptions.map((staff) => (
            <option key={staff.id} value={staff.id}>
              {staff.name}
            </option>
          ))}
        </Select>
      </Field>

      {mode === "create" ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Temporary password" htmlFor={`password-${key}`} required>
              <Input
                id={`password-${key}`}
                name="password"
                type="password"
                autoComplete="new-password"
                required
              />
            </Field>
            <Field label="Confirm password" htmlFor={`confirmPassword-${key}`} required>
              <Input
                id={`confirmPassword-${key}`}
                name="confirmPassword"
                type="password"
                autoComplete="new-password"
                required
              />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm font-medium text-ink">
            <input
              type="checkbox"
              name="mustChangePassword"
              defaultChecked
              className="size-4 rounded border-line accent-[var(--brand)]"
            />
            Require a password change at first sign-in
          </label>
        </>
      ) : null}

      <Button type="submit" disabled={pending}>
        {mode === "create" ? <Plus className="size-4" /> : <Save className="size-4" />}
        {pending ? "Saving…" : mode === "create" ? "Create account" : "Save account"}
      </Button>
    </form>
  );
}
