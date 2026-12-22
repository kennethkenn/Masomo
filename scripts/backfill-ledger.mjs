// One-time, idempotent backfill of the append-only ledger from existing charges
// and payments. Safe to run repeatedly: it only inserts missing opening entries.
import "dotenv/config";
import { Client } from "pg";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL is required.");
  process.exit(1);
}

const client = new Client({ connectionString });
await client.connect();

try {
  await client.query("BEGIN");

  const charges = await client.query(`
    INSERT INTO "LedgerEntry" (
      id, "schoolId", "studentId", "termId", type, amount, description, "chargeId", "createdAt"
    )
    SELECT
      'ledger_c_' || md5('charge:' || c.id),
      c."schoolId",
      c."studentId",
      c."termId",
      'CHARGE'::"LedgerEntryType",
      COALESCE(SUM(ci.amount), 0),
      'Term fee charge',
      c.id,
      c."createdAt"
    FROM "Charge" c
    LEFT JOIN "ChargeItem" ci ON ci."chargeId" = c.id
    WHERE NOT EXISTS (
      SELECT 1 FROM "LedgerEntry" l
      WHERE l."chargeId" = c.id AND l.type = 'CHARGE'
    )
    GROUP BY c.id, c."schoolId", c."studentId", c."termId", c."createdAt"
    HAVING COALESCE(SUM(ci.amount), 0) > 0
    ON CONFLICT (id) DO NOTHING
  `);

  const payments = await client.query(`
    INSERT INTO "LedgerEntry" (
      id, "schoolId", "studentId", "termId", type, amount, description,
      "receiptNo", reference, "paymentId", "recordedById", "createdAt"
    )
    SELECT
      'ledger_p_' || md5('payment:' || p.id),
      p."schoolId",
      p."studentId",
      p."termId",
      'PAYMENT'::"LedgerEntryType",
      p.amount,
      'Fee payment',
      p."receiptNo",
      COALESCE(p.reference, ''),
      p.id,
      p."recordedById",
      p."paidAt"
    FROM "Payment" p
    WHERE NOT EXISTS (
      SELECT 1 FROM "LedgerEntry" l
      WHERE l."paymentId" = p.id AND l.type = 'PAYMENT'
    )
    ON CONFLICT (id) DO NOTHING
  `);

  await client.query("COMMIT");
  console.log(
    `Ledger backfill complete: ${charges.rowCount ?? 0} charge entries, ${payments.rowCount ?? 0} payment entries inserted.`,
  );
} catch (error) {
  await client.query("ROLLBACK");
  console.error("Ledger backfill failed:", error);
  process.exitCode = 1;
} finally {
  await client.end();
}
