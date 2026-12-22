import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { LoginForm } from "./login-form";
import { MasomoWordmark } from "@/components/logo";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  let school;
  try {
    school = await db.school.findFirst({
      select: { id: true, name: true, setupCompletedAt: true },
    });
  } catch (error) {
    console.error("database setup check failed", error);
    redirect("/setup");
  }
  if (!school || !school.setupCompletedAt) redirect("/setup");

  const session = await getSession();
  if (session) redirect("/");

  const params = await searchParams;
  return <LoginForm school={school.name} next={params.next ?? "/"} />;
}
