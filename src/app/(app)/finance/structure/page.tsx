import { Fragment } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Receipt, Trash2, Wallet } from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { can, requireModule } from "@/lib/rbac";
import { formatKES } from "@/lib/domain/format";
import {
  Badge,
  Card,
  EmptyState,
  PageHeader,
  SectionHeading,
  Select,
  TableShell,
  Td,
  Th,
  buttonStyles,
} from "@/components/ui";
import { FeeStructureForm } from "./structure-form";
import { deleteFeeStructure } from "./actions";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function one(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value) || "";
}

export default async function FeeStructurePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const user = await requireCapability("finance.view");
  const school = await requireSchool();
  if (!requireModule(school.modules, "FINANCE")) redirect("/forbidden");
  const canManage = can(user.role, "finance.manage");

  const [terms, classes, feeStructures] = await Promise.all([
    db.term.findMany({
      where: { schoolId: school.id },
      orderBy: [{ year: "desc" }, { label: "asc" }],
      select: { id: true, label: true, year: true, isActive: true },
    }),
    db.schoolClass.findMany({
      where: { schoolId: school.id },
      orderBy: [{ level: "asc" }, { name: "asc" }],
      select: { id: true, name: true },
    }),
    db.feeStructure.findMany({
      where: { schoolId: school.id },
      orderBy: [{ term: { year: "desc" } }, { createdAt: "desc" }],
      include: {
        term: true,
        class: true,
        items: { orderBy: { sortOrder: "asc" } },
      },
    }),
  ]);

  const activeTerm = terms.find((term) => term.isActive);
  const requestedTerm = one(params.term);
  const selectedTerm = requestedTerm || activeTerm?.id || "all";
  const selectedCategory = one(params.category);
  const visible = feeStructures.filter((row) => {
    if (selectedTerm !== "all" && row.termId !== selectedTerm) return false;
    if (selectedCategory === "DAY" || selectedCategory === "BOARDER") return row.category === selectedCategory;
    return true;
  });
  const grouped = new Map<string, typeof visible>();
  for (const row of visible) {
    const key = `${row.term.year}-${row.term.label}-${row.termId}`;
    const bucket = grouped.get(key) ?? [];
    bucket.push(row);
    grouped.set(key, bucket);
  }

  return (
    <>
      <PageHeader
        title="Fee structures"
        description={
          feeStructures.length
            ? `${visible.length} of ${feeStructures.length} schedules`
            : "Set a schedule for each class and term."
        }
        actions={
          <Link href="/finance/collect" className={buttonStyles("secondary")}>
            <Wallet className="size-3.5" /> Collect payment
          </Link>
        }
      />

      <form method="get" className="mb-4 flex flex-wrap items-center gap-2">
        <Select name="term" defaultValue={selectedTerm} aria-label="Term" className="w-auto min-w-40">
          <option value="all">All terms</option>
          {terms.map((term) => (
            <option key={term.id} value={term.id}>
              {term.label} {term.year}
              {term.isActive ? " (current)" : ""}
            </option>
          ))}
        </Select>
        <Select name="category" defaultValue={selectedCategory} aria-label="Category" className="w-auto min-w-36">
          <option value="">Day and boarding</option>
          <option value="DAY">Day</option>
          <option value="BOARDER">Boarding</option>
        </Select>
        <button type="submit" className={buttonStyles("secondary", "sm")}>
          Show
        </button>
      </form>

      <Card className="mb-6 overflow-hidden">
        {visible.length ? (
          <TableShell>
            <table className="table mb-0">
              <thead>
                <tr>
                  <Th>Class</Th>
                  <Th>Category</Th>
                  <Th>Items</Th>
                  <Th className="text-right">Total</Th>
                  {canManage ? <Th /> : null}
                </tr>
              </thead>
              <tbody>
                {[...grouped.entries()].map(([key, rows]) => (
                  <Fragment key={key}>
                    {selectedTerm === "all" ? (
                      <tr>
                        <td colSpan={canManage ? 5 : 4} className="bg-canvas/50 text-xs font-semibold text-muted">
                          {rows[0] ? `${rows[0].term.label} ${rows[0].term.year}` : ""}
                          <span className="ml-2 font-normal">{rows.length}</span>
                        </td>
                      </tr>
                    ) : null}
                    {rows.map((row) => {
                      const total = row.items.reduce((sum, item) => sum + item.amount, 0);
                      const preview = row.items
                        .slice(0, 3)
                        .map((item) => item.name)
                        .join(", ");
                      const extra = row.items.length > 3 ? ` +${row.items.length - 3}` : "";
                      return (
                        <tr key={row.id}>
                          <Td>
                            <span className="text-[13px] font-medium text-ink">
                              {row.class ? row.class.name : "All classes"}
                            </span>
                          </Td>
                          <Td>
                            <Badge tone="neutral">{row.category === "BOARDER" ? "Boarding" : "Day"}</Badge>
                          </Td>
                          <Td>
                            <details>
                              <summary className="cursor-pointer text-xs text-muted">
                                {preview || "No items"}
                                {extra}
                              </summary>
                              <dl className="mt-2 space-y-1">
                                {row.items.map((item) => (
                                  <div key={item.id} className="flex items-center justify-between gap-3 text-xs">
                                    <dt className="text-muted">{item.name}</dt>
                                    <dd className="tabular text-ink">{formatKES(item.amount)}</dd>
                                  </div>
                                ))}
                              </dl>
                            </details>
                          </Td>
                          <Td className="text-right">
                            <span className="tabular text-[13px] font-semibold text-ink">{formatKES(total)}</span>
                          </Td>
                          {canManage ? (
                            <Td className="text-right">
                              <form action={deleteFeeStructure}>
                                <input type="hidden" name="id" value={row.id} />
                                <button
                                  type="submit"
                                  className="inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-xs font-medium text-danger hover:underline"
                                >
                                  <Trash2 className="size-3" /> Remove
                                </button>
                              </form>
                            </Td>
                          ) : null}
                        </tr>
                      );
                    })}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </TableShell>
        ) : (
          <div className="p-5">
            <EmptyState
              icon={Receipt}
              title={feeStructures.length ? "Nothing matches this filter" : "No fee structures yet"}
              description={
                feeStructures.length
                  ? "Choose another term or category."
                  : "Add a fee schedule by class and term."
              }
            />
          </div>
        )}
      </Card>

      {canManage ? (
        <Card className="p-5 sm:p-6">
          <SectionHeading title="New or updated schedule" className="mb-4" />
          <FeeStructureForm terms={terms} classes={classes} />
        </Card>
      ) : null}
    </>
  );
}
