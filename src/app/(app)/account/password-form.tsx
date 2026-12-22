"use client";

import { useActionState } from "react";
import { KeyRound } from "lucide-react";
import { changePassword, type PasswordState } from "@/lib/actions/auth";
import { Button, Field, Input } from "@/components/ui";

export function PasswordForm() {
  const [state, action, pending] = useActionState<PasswordState | undefined, FormData>(
    changePassword,
    undefined,
  );

  return (
    <form action={action} className="space-y-4">
      <Field label="Current password" htmlFor="currentPassword" required>
        <Input
          id="currentPassword"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
        />
      </Field>
      <Field
        label="New password"
        htmlFor="newPassword"
        hint="At least 10 characters with a letter, number and symbol."
        required
      >
        <Input id="newPassword" name="newPassword" type="password" autoComplete="new-password" required />
      </Field>
      <Field label="Confirm new password" htmlFor="confirmPassword" required>
        <Input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
        />
      </Field>

      {state?.error ? (
        <p className="rounded-md border border-[var(--bs-danger-border-subtle)] bg-[var(--bs-danger-bg-subtle)] px-3 py-2 text-xs text-[var(--bs-danger-text-emphasis)]">
          {state.error}
        </p>
      ) : null}
      {state?.success ? (
        <p className="rounded-md border border-[var(--bs-success-border-subtle)] bg-[var(--bs-success-bg-subtle)] px-3 py-2 text-xs text-[var(--bs-success-text-emphasis)]">
          {state.success}
        </p>
      ) : null}

      <Button type="submit" disabled={pending}>
        <KeyRound className="size-4" />
        {pending ? "Updating…" : "Update password"}
      </Button>
    </form>
  );
}
