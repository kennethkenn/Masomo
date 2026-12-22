import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Package } from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { can, requireModule } from "@/lib/rbac";
import { formatDate, formatDateTime, formatKES, dateInputValue } from "@/lib/domain/format";
import {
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
  PageHeader,
  SectionHeading,
  buttonStyles,
} from "@/components/ui";
import { InventoryForm } from "../inventory-form";
import { deleteInventoryItem } from "../actions";

export default async function InventoryItemPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireCapability("inventory.view");
  const school = await requireSchool();
  if (!requireModule(school.modules, "INVENTORY")) redirect("/forbidden");
  const { id } = await params;
  const query = await searchParams;
  const canManage = can(user.role, "inventory.manage");
  const notice = query.updated ? "Inventory item updated." : null;

  const item = await db.inventoryItem.findFirst({
    where: { id, schoolId: school.id },
  });
  if (!item) notFound();

  const condition = item.condition as InventoryConditionValue;

  return (
    <>
      <PageHeader
        title={item.name}
        description={`${item.code} · ${item.category}`}
        meta={<Badge tone={INVENTORY_CONDITION_TONES[condition]}>{INVENTORY_CONDITION_LABELS[condition]}</Badge>}
        actions={
          <Link href="/inventory" className={buttonStyles("secondary")}>
            Back to inventory
          </Link>
        }
      />

      {notice ? (
        <div className="mb-4">
          <Alert tone="success">{notice}</Alert>
        </div>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[1fr_2fr]">
        <div className="space-y-5">
          <Card className="p-5">
            <SectionHeading title="Stock summary" description="Current stock position and value." />
            <dl className="mt-4 grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs font-medium text-muted">Quantity</dt>
                <dd className="mt-1 font-semibold text-ink">
                  {item.quantity.toLocaleString("en-KE")} {item.unit}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted">Stock value</dt>
                <dd className="mt-1 font-semibold text-ink">{formatKES(item.quantity * item.unitCost)}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted">Unit cost</dt>
                <dd className="mt-1 text-ink">{formatKES(item.unitCost)}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted">Last checked</dt>
                <dd className="mt-1 text-ink">{formatDate(item.lastCheckedAt)}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted">Location</dt>
                <dd className="mt-1 text-ink">{item.location || "-"}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted">Custodian</dt>
                <dd className="mt-1 text-ink">{item.custodian || "-"}</dd>
              </div>
            </dl>
            {item.notes ? (
              <p className="mt-4 whitespace-pre-line rounded-md bg-canvas/60 px-3 py-2.5 text-xs text-muted">
                {item.notes}
              </p>
            ) : null}
            <p className="mt-4 text-[11px] text-muted">Added {formatDateTime(item.createdAt)}</p>
          </Card>

          {canManage ? (
            <Card className="p-5">
              <SectionHeading title="Remove item" description="This permanently removes the inventory line." />
              <form action={deleteInventoryItem} className="mt-4">
                <input type="hidden" name="id" value={item.id} />
                <Button type="submit" variant="danger" size="sm">
                  Delete item
                </Button>
              </form>
            </Card>
          ) : null}
        </div>

        <div>
          {canManage ? (
            <Card className="overflow-hidden">
              <div className="border-b border-line px-5 py-3.5">
                <SectionHeading title="Edit inventory item" description="Update stock levels, condition and location." />
              </div>
              <InventoryForm
                item={{
                  id: item.id,
                  code: item.code,
                  name: item.name,
                  category: item.category,
                  quantity: item.quantity,
                  unit: item.unit,
                  location: item.location,
                  condition,
                  unitCost: item.unitCost,
                  custodian: item.custodian,
                  notes: item.notes,
                  lastCheckedAt: dateInputValue(item.lastCheckedAt),
                }}
                defaultLastCheckedAt=""
              />
            </Card>
          ) : (
            <Card className="p-6">
              <EmptyState
                icon={Package}
                title="View only"
                description="Your role can view inventory but cannot edit stock records."
              />
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
