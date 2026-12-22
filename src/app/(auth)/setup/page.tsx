import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { SetupForm, type SetupDefaults } from "./setup-form";

export const dynamic = "force-dynamic";

function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

export default async function SetupPage() {
  let school;
  try {
    school = await db.school.findFirst({
      select: { id: true, setupCompletedAt: true },
    });
  } catch (error) {
    console.error("database setup page check failed", error);
    school = null;
  }
  if (school?.setupCompletedAt) redirect("/login");

  const session = await getSession();
  if (session) redirect("/");

  const now = new Date();
  const opens = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const closes = new Date(opens);
  closes.setUTCDate(closes.getUTCDate() + 90);
  const next = new Date(opens);
  next.setUTCDate(next.getUTCDate() + 120);

  const month = now.getUTCMonth();
  const termLabel = month < 4 ? "Term 1" : month < 8 ? "Term 2" : "Term 3";

  const defaults: SetupDefaults = {
    year: now.getUTCFullYear(),
    termLabel,
    opens: isoDate(opens),
    closes: isoDate(closes),
    nextTermStarts: isoDate(next),
  };

  return <SetupForm defaults={defaults} />;
}
