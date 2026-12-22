import "server-only";

import { db } from "@/lib/db";
import type { Role } from "@/lib/rbac";
import type { Prisma } from "@/generated/prisma/client";

export interface AuditInput {
  schoolId: string;
  actorId?: string | null;
  actorName: string;
  role?: Role | null;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  outcome?: "SUCCESS" | "DENIED";
  diff?: Prisma.InputJsonValue;
  ip?: string | null;
}

export async function logAudit(input: AuditInput) {
  try {
    await db.auditLog.create({
      data: {
        schoolId: input.schoolId,
        actorId: input.actorId ?? null,
        actorName: input.actorName,
        role: input.role ?? null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        summary: input.summary,
        outcome: input.outcome ?? "SUCCESS",
        diff: input.diff,
        ip: input.ip ?? null,
      },
    });
  } catch (error) {
    // Auditing must never take down a user-facing operation.
    console.error("audit log failed", error);
  }
}
