import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const school = await db.school.findFirst({ select: { id: true } });
  if (!school) redirect("/setup");

  const session = await getSession();
  if (session) redirect("/");

  const params = await searchParams;
  return <LoginForm next={params.next ?? "/"} />;
}
