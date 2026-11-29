import { pool } from "../db/pool";
import { integrations } from "../modules/integrations/adapters";

const MAX_ATTEMPTS = 5;

/**
 * Idempotent Transactional Outbox Worker (Assessments 08 & 09).
 * Polls pending outbox_events using SELECT ... FOR UPDATE SKIP LOCKED,
 * retries with exponential backoff, and routes exhausted jobs to DEAD_LETTER.
 */
export async function processOutboxBatch(batchSize = 10): Promise<number> {
  const client = await pool.connect();
  let processed = 0;
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `SELECT id, event_type, aggregate_id, payload, attempts
       FROM outbox_events
       WHERE status = 'PENDING' AND next_retry_at <= NOW()
       ORDER BY id ASC
       LIMIT $1
       FOR UPDATE SKIP LOCKED`,
      [batchSize]
    );

    for (const evt of rows) {
      try {
        if (evt.event_type === "PO_APPROVED") {
          await integrations.dispatchVendorPo(
            evt.payload.vendorCode,
            evt.payload.poNumber,
            Number(evt.payload.totalAmount)
          );
        } else if (evt.event_type === "INVOICE_POSTED") {
          await integrations.sendEmail(
            evt.payload.recipientEmail,
            `Invoice ${evt.payload.invoiceNumber} Posted`,
            `Amount: ${evt.payload.totalAmount}`,
            String(evt.aggregate_id)
          );
        }
        await client.query(`UPDATE outbox_events SET status = 'PROCESSED' WHERE id = $1`, [evt.id]);
        processed += 1;
      } catch (err) {
        const nextAttempts = Number(evt.attempts) + 1;
        const nextStatus = nextAttempts >= MAX_ATTEMPTS ? "DEAD_LETTER" : "PENDING";
        const backoffSec = Math.pow(2, nextAttempts) * 10;
        await client.query(
          `UPDATE outbox_events
           SET status = $1, attempts = $2, last_error = $3, next_retry_at = NOW() + ($4 || ' seconds')::interval
           WHERE id = $5`,
          [nextStatus, nextAttempts, err instanceof Error ? err.message : String(err), backoffSec, evt.id]
        );
      }
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
  return processed;
}

if (require.main === module) {
  const interval = setInterval(() => {
    processOutboxBatch().catch((err) => console.error("Outbox poll error:", err));
  }, 5000);
  process.on("SIGTERM", () => {
    clearInterval(interval);
    pool.end().then(() => process.exit(0));
  });
}
