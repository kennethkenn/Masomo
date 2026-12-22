import "server-only";

import { redirect } from "next/navigation";
import { can, type Capability } from "@/lib/rbac";
import { requireUser } from "./session";

export async function requireCapability(capability: Capability) {
  const user = await requireUser();
  if (!can(user.role, capability)) {
    redirect("/forbidden");
  }
  return user;
}

export async function assertCapability(capability: Capability) {
  const user = await requireUser();
  if (!can(user.role, capability)) {
    return { ok: false as const, error: "You do not have permission to do that." };
  }
  return { ok: true as const, user };
}
