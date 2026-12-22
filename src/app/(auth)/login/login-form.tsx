"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ShieldCheck } from "lucide-react";
import { signIn, type LoginState } from "./actions";
import { Button, Field, Input } from "@/components/ui";
import { MasomoWordmark } from "@/components/logo";

export function LoginForm({
  school,
  next,
}: {
  school: string;
  next: string;
}) {
  const [state, action, pending] = useActionState<LoginState | undefined, FormData>(
    signIn,
    undefined,
  );

  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center px-6 pb-16">
      <div className="card w-full max-w-[400px] p-8 sm:p-10">
        <div className="mb-6 flex flex-col items-center gap-2">
          <MasomoWordmark className="text-ink tracking-tight" />
          <p className="text-xs font-medium text-muted uppercase tracking-wider">
            {school} · Sign in
          </p>
        </div>

        <form action={action} className="mt-4 space-y-4">
          <input type="hidden" name="next" value={next} />

          <Field label="Email address" htmlFor="email" required>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              placeholder="you@school.ac.ke"
              required
              className="pl-9"
            />
          </Field>

          <Field label="Password" htmlFor="password" required>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              required
              className="pl-9"
            />
          </Field>

          {state?.error ? (
            <div role="alert" className="alert alert-danger px-3 py-2 text-xs">
              {state.error}
            </div>
          ) : null}

          <Button type="submit" size="lg" className="w-full" disabled={pending}>
            {pending ? "Signing in…" : `Sign in to ${school}`}
          </Button>
        </form>

        <div className="mt-8 flex flex-col items-center gap-3 rounded-lg border border-line bg-[var(--color-surface)] p-4">
          <ShieldCheck className="size-4 text-success" />
          <p className="text-xs text-muted text-center leading-5">
            Access is limited to staff accounts created during setup.{" "}
            <span className="font-medium text-ink">
              Forgot your credentials? Ask your school administrator.
            </span>
          </p>
        </div>

        <p className="mt-8 text-center text-xs text-muted">
          New school?{" "}
          <Link href="/setup" className="font-medium text-brand hover:underline">
            Set up Masomo
          </Link>
        </p>
      </div>
    </div>
  );
}
