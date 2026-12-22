"use client";

import { useActionState } from "react";
import { ArrowRight, Building2, CalendarRange, ShieldCheck } from "lucide-react";
import { completeSetup, type SetupState } from "./actions";
import { Button, Field, Input } from "@/components/ui";

export interface SetupDefaults {
  year: number;
  termLabel: string;
  opens: string;
  closes: string;
  nextTermStarts: string;
}

export function SetupForm({ defaults }: { defaults: SetupDefaults }) {
  const [state, action, pending] = useActionState<SetupState | undefined, FormData>(
    completeSetup,
    undefined,
  );

  return (
    <div className="card mx-auto w-full max-w-[760px] shadow-sm">
      <div className="p-6 sm:p-8">
        <h1 className="text-2xl font-bold text-ink sm:text-3xl">Create your school workspace</h1>
        <p className="mt-1 text-sm text-muted">
          This takes one minute. It creates the school, the first academic term and your principal
          account.
        </p>

        <form action={action} className="mt-6 space-y-7">
          <section className="space-y-4">
            <div className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-md bg-brand/10 text-brand">
                <Building2 className="size-5" />
              </span>
              <div>
                <h2 className="text-base font-bold text-ink">School details</h2>
                <p className="text-xs text-muted">
                  Appears on receipts, reports and report cards.
                </p>
              </div>
            </div>

            <Field label="School name" htmlFor="schoolName" required>
              <Input id="schoolName" name="schoolName" placeholder="e.g. Hillcrest Academy" required />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="County" htmlFor="county">
                <Input id="county" name="county" placeholder="Nakuru" />
              </Field>
              <Field label="Phone" htmlFor="phone">
                <Input id="phone" name="phone" placeholder="+254 712 345 678" />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="School email" htmlFor="schoolEmail">
                <Input id="schoolEmail" name="schoolEmail" type="email" placeholder="info@school.ac.ke" />
              </Field>
              <Field label="Motto" htmlFor="motto">
                <Input id="motto" name="motto" placeholder="Learn. Serve. Lead." />
              </Field>
            </div>

            <Field
              label="Brand colour"
              htmlFor="primaryColor"
              hint="Used across the workspace and printed documents."
            >
              <div className="flex items-center gap-3">
                <input
                  id="primaryColor"
                  name="primaryColor"
                  type="color"
                  defaultValue="#1e4d40"
                  className="form-control form-control-color h-10 w-16 cursor-pointer p-1"
                />
                <span className="text-sm text-muted">Choose the school&apos;s primary colour.</span>
              </div>
            </Field>
          </section>

          <section className="space-y-4 border-t border-line pt-6">
            <div className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-md bg-brand/10 text-brand">
                <CalendarRange className="size-5" />
              </span>
              <div>
                <h2 className="text-base font-bold text-ink">First academic term</h2>
                <p className="text-xs text-muted">You can add more terms later.</p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Term label" htmlFor="termLabel" required>
                <Input id="termLabel" name="termLabel" defaultValue={defaults.termLabel} required />
              </Field>
              <Field label="Year" htmlFor="year" required>
                <Input id="year" name="year" type="number" defaultValue={defaults.year} required />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Opens" htmlFor="opens" required>
                <Input id="opens" name="opens" type="date" defaultValue={defaults.opens} required />
              </Field>
              <Field label="Closes" htmlFor="closes" required>
                <Input id="closes" name="closes" type="date" defaultValue={defaults.closes} required />
              </Field>
            </div>

            <Field label="Next term starts" htmlFor="nextTermStarts">
              <Input
                id="nextTermStarts"
                name="nextTermStarts"
                type="date"
                defaultValue={defaults.nextTermStarts}
              />
            </Field>
          </section>

          <section className="space-y-4 border-t border-line pt-6">
            <div className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-md bg-brand/10 text-brand">
                <ShieldCheck className="size-5" />
              </span>
              <div>
                <h2 className="text-base font-bold text-ink">Principal account</h2>
                <p className="text-xs text-muted">The first account has full access.</p>
              </div>
            </div>

            <Field label="Full name" htmlFor="adminName" required>
              <Input id="adminName" name="adminName" placeholder="e.g. William Kamau" required />
            </Field>
            <Field label="Email address" htmlFor="adminEmail" required>
              <Input
                id="adminEmail"
                name="adminEmail"
                type="email"
                autoComplete="username"
                placeholder="principal@school.ac.ke"
                required
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Password"
                htmlFor="password"
                hint="At least 10 characters with a letter, number and symbol."
                required
              >
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  required
                />
              </Field>
              <Field label="Confirm password" htmlFor="confirmPassword" required>
                <Input
                  id="confirmPassword"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  required
                />
              </Field>
            </div>
          </section>

          {state?.error ? (
            <div role="alert" className="alert alert-danger mb-0 px-3 py-2 text-sm">
              {state.error}
            </div>
          ) : null}

          <Button type="submit" size="lg" className="w-full" disabled={pending}>
            {pending ? "Creating workspace…" : "Create workspace"}
            {!pending ? <ArrowRight className="size-4" /> : null}
          </Button>
        </form>
      </div>
    </div>
  );
}
