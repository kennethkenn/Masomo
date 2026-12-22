"use client";

import { useActionState } from "react";
import { AlertTriangle, CheckCircle2, KeyRound } from "lucide-react";
import { resetAccountPassword, type AccountFormState } from "./actions";
import { Alert, Button, Field, Input } from "@/components/ui";

export function PasswordResetForm({ accountId, name }: { accountId: string; name: string }) {
  const [state, formAction, pending] = useActionState<AccountFormState | undefined, FormData>(
    resetAccountPassword,
    undefined,
  );

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="id" value={accountId} />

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
        <Field label="New password" htmlFor={`newPassword-${accountId}`} required>
          <Input
            id={`newPassword-${accountId}`}
            name="newPassword"
            type="password"
            autoComplete="new-password"
            required
          />
        </Field>
        <Field label="Confirm password" htmlFor={`confirmPassword-${accountId}`} required>
          <Input
            id={`confirmPassword-${accountId}`}
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            required
          />
        </Field>
      </div>

      <Button type="submit" variant="secondary" size="sm" disabled={pending}>
        <KeyRound className="size-3.5" /> {pending ? "Resetting…" : `Reset password for ${name.split(" ")[0]}`}
      </Button>
      <p className="text-xs leading-5 text-muted">
        The person is signed out everywhere else and must choose a new password at next sign-in.
      </p>
    </form>
  );
}
