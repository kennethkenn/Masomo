"use client";

import { useActionState } from "react";
import { AlertTriangle, CheckCircle2, Save } from "lucide-react";
import { updateSchoolProfile, type SchoolFormState } from "./actions";
import { Alert, Button, Field, Input, Textarea } from "@/components/ui";
import { LogoMark } from "@/components/logo";

export interface SchoolProfile {
  name: string;
  legalName: string;
  code: string;
  county: string;
  subCounty: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  motto: string;
  primaryColor: string;
  logoPath: string | null;
}

export function SchoolForm({
  school,
  readOnly,
}: {
  school: SchoolProfile;
  readOnly: boolean;
}) {
  const [state, formAction, pending] = useActionState<SchoolFormState | undefined, FormData>(
    updateSchoolProfile,
    undefined,
  );

  return (
    <form action={formAction} className="space-y-5">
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

      <fieldset disabled={readOnly} className="space-y-5 disabled:opacity-70">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="School name" htmlFor="name" required className="sm:col-span-2">
            <Input id="name" name="name" defaultValue={school.name} maxLength={120} required />
          </Field>
          <Field label="Registered name" htmlFor="legalName" hint="Optional, as it appears on official documents.">
            <Input id="legalName" name="legalName" defaultValue={school.legalName} maxLength={160} />
          </Field>
          <Field label="School code" htmlFor="code" hint="Ministry or exam centre code.">
            <Input id="code" name="code" defaultValue={school.code} maxLength={40} />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="County" htmlFor="county">
            <Input id="county" name="county" defaultValue={school.county} maxLength={80} />
          </Field>
          <Field label="Sub-county" htmlFor="subCounty">
            <Input id="subCounty" name="subCounty" defaultValue={school.subCounty} maxLength={80} />
          </Field>
        </div>

        <Field label="Address" htmlFor="address">
          <Textarea
            id="address"
            name="address"
            defaultValue={school.address}
            maxLength={200}
            className="min-h-16"
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Phone" htmlFor="phone">
            <Input id="phone" name="phone" defaultValue={school.phone} maxLength={40} />
          </Field>
          <Field label="Email" htmlFor="email">
            <Input id="email" name="email" type="email" defaultValue={school.email} maxLength={120} />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Website" htmlFor="website">
            <Input
              id="website"
              name="website"
              defaultValue={school.website}
              placeholder="https://school.ac.ke"
              maxLength={300}
            />
          </Field>
          <Field label="Motto" htmlFor="motto">
            <Input id="motto" name="motto" defaultValue={school.motto} maxLength={160} />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Brand colour" htmlFor="primaryColor" hint="Used across the workspace and printed documents.">
            <div className="flex items-center gap-2">
              <input
                id="primaryColor"
                name="primaryColor"
                type="color"
                defaultValue={school.primaryColor}
                className="form-control form-control-color h-10 w-14 cursor-pointer p-1"
              />
              <Input
                aria-label="Brand colour hex value"
                defaultValue={school.primaryColor}
                readOnly
                className="h-10 font-mono text-xs uppercase"
              />
            </div>
          </Field>
          <Field label="School logo" htmlFor="logoFile" hint="Upload a PNG, JPEG, or WebP image up to 2 MB.">
            <div className="flex items-center gap-3">
              <LogoMark logoPath={school.logoPath} size={48} className="rounded border border-border bg-white" />
              <Input id="logoFile" name="logoFile" type="file" accept="image/png,image/jpeg,image/webp" />
            </div>
            {school.logoPath ? (
              <label className="mt-2 inline-flex items-center gap-2 text-xs text-muted">
                <input type="checkbox" name="removeLogo" className="form-check-input m-0" />
                Remove current logo
              </label>
            ) : null}
          </Field>
        </div>
      </fieldset>

      {!readOnly ? (
        <div className="flex items-center gap-2 pt-1">
          <Button type="submit" disabled={pending}>
            <Save className="size-4" /> {pending ? "Saving…" : "Save profile"}
          </Button>
          <p className="text-xs text-muted">Changes appear immediately across the workspace.</p>
        </div>
      ) : null}
    </form>
  );
}
