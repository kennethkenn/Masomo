import Link from "next/link";
import { redirect } from "next/navigation";
import { Package } from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { can, requireModule } from "@/lib/rbac";
import { formatDate, formatKES, dateInputValue } from "@/lib/domain/format";
import { todayInNairobi } from "@/lib/domain/attendance";
import {
  INVENTORY_CATEGORIES,
  INVENTORY_CONDITION_LABELS,
  INVENTORY_CONDITION_TONES,
  type InventoryConditionValue,
} from "@/lib/domain/operations";
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  MetricStrip,
  PageHeader,
  SectionHeading,
  Select,
  TableShell,
  Td,
  Th,
  buttonStyles,
} from "@/components/ui";
import { InventoryForm } from "./inventory-form";
import { deleteInventoryItem } from "./actions";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function one(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value) || "";
}

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requireCapability("inventory.view");
  const school = await requireSchool();
  if (!requireModule(school.modules, "INVENTORY")) redirect("/forbidden");
  const params = await searchParams;
  const canManage = can(user.role, "inventory.manage");

  const items = await db.inventoryItem.findMany({
    where: { schoolId: school.id },
    orderBy: [{ category: "asc" }, { name: "asc" }],
  });

  const q = one(params.q).trim().toLowerCase();
  const requestedCategory = one(params.category);
  const categoryFilter = requestedCategory;
  const requestedCondition = one(params.condition);
  const conditionFilter = ["NEW", "GOOD", "FAIR", "POOR", "DAMAGED"].includes(requestedCondition)
    ? requestedCondition
    : "";

  const visibleItems = items.filter((item) => {
    if (categoryFilter && item.category !== categoryFilter) return false;
    if (conditionFilter && item.condition !== conditionFilter) return false;
    if (q) {
      const haystack = `${item.code} ${item.name} ${item.category} ${item.location} ${item.custodian}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
  const categories = [...new Set([...items.map((item) => item.category), ...INVENTORY_CATEGORIES])].sort();

  const totalUnits = items.reduce((sum, item) => sum + item.quantity, 0);
  const totalValue = items.reduce((sum, item) => sum + item.quantity * item.unitCost, 0);
  const lowStock = items.filter((item) => item.quantity <= 5).length;
  const needsAttention = items.filter(
    (item) => item.condition === "POOR" || item.condition === "DAMAGED",
  ).length;

  const notice = one(params.created)
    ? "Inventory item added."
    : one(params.deleted)
      ? "Inventory item deleted."
      : null;
  const error = one(params.error) || null;

  return (
    <>
      <PageHeader
        title="Inventory & assets"
        description="Track school supplies, textbooks, equipment and their condition."
      />

      {notice ? (
        <div className="mb-4">
          <Alert tone="success">{notice}</Alert>
        </div>
      ) : null}
      {error ? (
        <div className="mb-4">
          <Alert tone="danger">{error}</Alert>
        </div>
      ) : null}

      <MetricStrip
        className="mb-5"
        items={[
          { label: "Total units", value: totalUnits.toLocaleString("en-KE"), hint: `${items.length} item types` },
          { label: "Stock value", value: formatKES(totalValue, { compact: true }) },
          { label: "Low stock", value: String(lowStock), hint: "5 units or fewer", tone: lowStock > 0 ? "warning" : "default" },
          { label: "Needs attention", value: String(needsAttention), hint: "Poor or damaged", tone: needsAttention > 0 ? "danger" : "default" },
        ]}
      />

      <div className="grid gap-5 xl:grid-cols-[1fr_2fr]">
        <div>
          {canManage ? (
            <Card className="overflow-hidden">
              <div className="border-b border-line px-5 py-3.5">
                <SectionHeading
                  title="Add inventory item"
                  description="Register a new stock line or fixed asset."
                />
              </div>
              <InventoryForm defaultLastCheckedAt={todayInNairobi()} />
            </Card>
          ) : null}
        </div>

        <div className="space-y-4">
          <form method="get" className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              name="q"
              defaultValue={one(params.q)}
              placeholder="Search code, name, location…"
              aria-label="Search inventory"
              className="form-control h-9 w-auto min-w-48 text-xs"
            />
            <Select
              name="category"
              defaultValue={categoryFilter}
              aria-label="Category"
              className="w-auto min-w-36"
            >
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </Select>
            <Select
              name="condition"
              defaultValue={conditionFilter}
              aria-label="Condition"
              className="w-auto min-w-32"
            >
              <option value="">All conditions</option>
              {Object.entries(INVENTORY_CONDITION_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
            <button type="submit" className={buttonStyles("secondary", "sm")}>
              Filter
            </button>
          </form>

          <Card className="overflow-hidden">
            <TableShell>
              <table className="table table-hover mb-0 text-left text-sm">
                <thead>
                  <tr>
                    <Th>Item</Th>
                    <Th>Stock</Th>
                    <Th>Location &amp; custodian</Th>
                    <Th>Condition</Th>
                    <Th className="text-right">Value</Th>
                    {canManage ? <Th className="text-right">Actions</Th> : null}
                  </tr>
                </thead>
                <tbody>
                  {visibleItems.length ? (
                    visibleItems.map((item) => {
                      const condition = item.condition as InventoryConditionValue;
                      return (
                        <tr key={item.id} className="align-top">
                          <Td>
                            <Link
                              href={`/inventory/${item.id}`}
                              className="text-sm font-medium text-ink hover:text-brand"
                            >
                              {item.name}
                            </Link>
                            <p className="font-mono text-[11px] text-muted">{item.code}</p>
                            <p className="mt-0.5 text-xs text-muted">{item.category}</p>
                          </Td>
                          <Td>
                            <span className="tabular text-sm font-semibold text-ink">
                              {item.quantity.toLocaleString("en-KE")} {item.unit}
                            </span>
                            {item.quantity <= 5 ? (
                              <p className="mt-1">
                                <Badge tone="warning">Low stock</Badge>
                              </p>
                            ) : null}
                          </Td>
                          <Td>
                            <p className="text-xs text-ink">{item.location || "—"}</p>
                            <p className="text-xs text-muted">{item.custodian || "No custodian"}</p>
                            <p className="mt-0.5 text-[11px] text-muted">
                              Checked {formatDate(item.lastCheckedAt)}
                            </p>
                          </Td>
                          <Td>
                            <Badge tone={INVENTORY_CONDITION_TONES[condition]}>
                              {INVENTORY_CONDITION_LABELS[condition]}
                            </Badge>
                          </Td>
                          <Td className="text-right">
                            <span className="tabular text-sm font-semibold text-ink">
                              {formatKES(item.quantity * item.unitCost)}
                            </span>
                            <p className="text-[11px] text-muted">
                              @ {formatKES(item.unitCost)}
                            </p>
                          </Td>
                          {canManage ? (
                            <Td className="text-right">
                              <div className="flex flex-wrap justify-end gap-1.5">
                                <Link
                                  href={`/inventory/${item.id}`}
                                  className={buttonStyles("secondary", "sm")}
                                >
                                  Edit
                                </Link>
                                <form action={deleteInventoryItem}>
                                  <input type="hidden" name="id" value={item.id} />
                                  <Button
                                    type="submit"
                                    variant="ghost"
                                    size="sm"
                                    className="text-danger hover:text-danger"
                                  >
                                    Delete
                                  </Button>
                                </form>
                              </div>
                            </Td>
                          ) : null}
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={canManage ? 6 : 5} className="py-10">
                        <EmptyState
                          icon={Package}
                          title="No inventory items"
                          description={
                            q || categoryFilter || conditionFilter
                              ? "No items match the selected filters."
                              : "Add textbooks, furniture and equipment to start tracking school assets."
                          }
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </TableShell>
          </Card>
        </div>
      </div>
    </>
  );
}
