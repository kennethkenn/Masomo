import Link from "next/link";
import { ScrollText, Search } from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/domain/format";
import {
  Alert,
  Badge,
  Card,
  EmptyState,
  Input,
  PageHeader,
  TableShell,
  Td,
  Th,
  buttonStyles,
} from "@/components/ui";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function AuditPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await requireCapability("audit.view");
  const school = await requireSchool();
  const params = await searchParams;
  const q = (Array.isArray(params.q) ? params.q[0] : params.q)?.trim() ?? "";

  const where: any = { schoolId: school.id };
  if (q) {
    where.OR = [
      { action: { contains: q, mode: "insensitive" } },
      { entityType: { contains: q, mode: "insensitive" } },
      { actorName: { contains: q, mode: "insensitive" } },
      { summary: { contains: q, mode: "insensitive" } },
    ];
  }

  const [logs, total] = await Promise.all([
    db.auditLog.findMany({
      where,
      orderBy: [{ at: "desc" }],
      take: 200,
    }),
    db.auditLog.count({ where }),
  ]);

  const error = Array.isArray(params.error) ? params.error[0] : params.error;

  return (
    <>
      <PageHeader
        title="Audit log"
        description={total ? `${total} events` : undefined}
      />

      {error ? (
        <div className="mb-4">
          <Alert tone="danger">{error}</Alert>
        </div>
      ) : null}

      <Card className="overflow-hidden">
        <form method="get" className="flex flex-col gap-2.5 border-b border-line p-3.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
            <Input
              name="q"
              defaultValue={q}
              placeholder="Search actor, action or summary…"
              className="pl-8"
              aria-label="Search audit log"
            />
          </div>
          <button type="submit" className={buttonStyles("secondary")}>
            Search
          </button>
          {q ? (
            <Link href="/audit" className={buttonStyles("ghost")}>
              Clear
            </Link>
          ) : null}
        </form>

        {logs.length ? (
          <TableShell>
            <table className="table mb-0">
              <thead>
                <tr>
                  <Th>Time</Th>
                  <Th>Actor</Th>
                  <Th>Event</Th>
                  <Th>Summary</Th>
                  <Th>Outcome</Th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id}>
                    <Td>
                      <span className="tabular whitespace-nowrap text-xs text-muted">
                        {formatDateTime(log.at)}
                      </span>
                    </Td>
                    <Td>
                      <span className="whitespace-nowrap text-[13px] font-medium text-ink">
                        {log.actorName}
                      </span>
                    </Td>
                    <Td>
                      <span className="whitespace-nowrap font-mono text-xs text-muted">
                        {log.action}
                      </span>
                    </Td>
                    <Td>
                      <span className="block max-w-[360px] truncate text-[13px] text-ink" title={log.summary}>
                        {log.summary}
                      </span>
                    </Td>
                    <Td>
                      <Badge tone={log.outcome === "SUCCESS" ? "success" : "danger"}>
                        {log.outcome === "SUCCESS" ? "Success" : "Denied"}
                      </Badge>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableShell>
        ) : (
          <div className="p-5">
            <EmptyState
              icon={ScrollText}
              title={q ? "No matching events" : "No activity yet"}
              description={q ? "Try a different search term." : "Changes appear here automatically."}
              action={
                q ? (
                  <Link href="/audit" className={buttonStyles("secondary", "sm")}>
                    Clear search
                  </Link>
                ) : null
              }
            />
          </div>
        )}
      </Card>
    </>
  );
}
