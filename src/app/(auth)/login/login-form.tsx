"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signIn, type LoginState } from "./actions";
import { Button, Field, Input } from "@/components/ui";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<LoginState | undefined, FormData>(
    signIn,
    undefined,
  );

  return (
    <div className="card mx-auto w-full max-w-[380px] p-6 sm:p-7">
      <h1 className="text-xl font-semibold tracking-[-0.02em] text-ink">Sign in</h1>
      <p className="mt-1 text-[13px] text-muted">Enter your school account credentials.</p>

      <form action={action} className="mt-5 space-y-4">
        <input type="hidden" name="next" value={next} />
        <Field label="Email" htmlFor="email" required>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            placeholder="you@school.ac.ke"
            required
          />
        </Field>
        <Field label="Password" htmlFor="password" required>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </Field>

        {state?.error ? (
          <div role="alert" className="alert alert-danger mb-0 px-3 py-2 text-xs">
            {state.error}
          </div>
        ) : null}

        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? "Signing in…" : "Sign in"}
        </Button>
      </form>

      <p className="mt-5 text-center text-xs text-muted">
        New school?{" "}
        <Link href="/setup" className="font-medium text-brand hover:underline">
          Set up Masomo
        </Link>
      </p>
    </div>
  );
}
