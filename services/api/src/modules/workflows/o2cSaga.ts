import crypto from "crypto";
import { withTransaction } from "../../db/pool";

export interface O2CWorkflowInput {
  organizationId: string;
  branchId: string;
  warehouseId: string;
  customerId: string;
  fiscalPeriodId: string;
  actorUserId: string;
  requestId: string;
  soNumber: string;
  invoiceNumber: string;
  itemId: string;
  inventoryAccountId: string;
  cogsAccountId: string;
  arAccountId: string;
  revenueAccountId: string;
  quantity: number;
  unitPrice: number;
  injectFailureAtStep?: "CONFIRM_SO" | "ISSUE_STOCK" | "POST_AR_INVOICE";
}

export interface O2CSagaResult {
  correlationId: string;
  status: "COMPLETED" | "COMPENSATED";
  completedSteps: string[];
  compensationLog: string[];
  soId?: string;
  invoiceId?: string;
  cogsTotal?: number;
  revenueTotal?: number;
  error?: string;
}

/**
 * Order-to-Cash (O2C) Transactional Saga Orchestrator (Assessment 07 & 12).
 * Steps:
 *   1. Confirm Sales Order (with customer credit limit check)
 *   2. Issue Stock (SERIALIZABLE, prevents negative stock) + Post COGS / Inventory JE
 *   3. Post AR Customer Invoice + Post AR / Sales Revenue JE
 * Automatic reverse-order compensation guarantees zero stock or GL drift on failure.
 */
export async function executeOrderToCashSaga(input: O2CWorkflowInput): Promise<O2CSagaResult> {
  const correlationId = `o2c-${crypto.randomUUID()}`;
  const completedSteps: string[] = [];
  const compensationLog: string[] = [];
  const revenueTotal = Number((input.quantity * input.unitPrice).toFixed(2));

  let soId: string | undefined;
  let invoiceId: string | undefined;
  let cogsJournalId: string | undefined;
  let cogsTotal = 0;
  let unitCostAtIssue = 0;

  try {
    await withTransaction(async (client) => {
      await client.query(
        `INSERT INTO workflow_sagas (organization_id, workflow_type, correlation_id, status, current_step, payload)
         VALUES ($1, 'ORDER_TO_CASH', $2, 'IN_PROGRESS', 'CONFIRM_SO', $3::jsonb)`,
        [input.organizationId, correlationId, JSON.stringify({ soNumber: input.soNumber, revenueTotal })]
      );
    });

    // STEP 1: Confirm Sales Order + Credit Limit Check
    if (input.injectFailureAtStep === "CONFIRM_SO") {
      throw new Error("Simulated failure at CONFIRM_SO stage.");
    }
    soId = await withTransaction(async (client) => {
      const custRes = await client.query(
        `SELECT credit_limit, status FROM customers WHERE id = $1 AND organization_id = $2`,
        [input.customerId, input.organizationId]
      );
      if (!custRes.rows.length || custRes.rows[0].status !== "ACTIVE") {
        throw new Error("Customer is missing or not ACTIVE.");
      }
      if (revenueTotal > Number(custRes.rows[0].credit_limit)) {
        throw new Error(`Order total ${revenueTotal} exceeds customer credit limit.`);
      }
      const soRes = await client.query(
        `INSERT INTO sales_orders (organization_id, branch_id, warehouse_id, customer_id, so_number, subtotal_amount, total_amount, status, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$6,'CONFIRMED',$7)
         RETURNING id`,
        [input.organizationId, input.branchId, input.warehouseId, input.customerId, input.soNumber, revenueTotal, input.actorUserId]
      );
      const id = soRes.rows[0].id as string;
      await client.query(
        `INSERT INTO sales_order_lines (sales_order_id, line_number, item_id, quantity, unit_price)
         VALUES ($1, 1, $2, $3, $4)`,
        [id, input.itemId, input.quantity, input.unitPrice]
      );
      return id;
    });
    completedSteps.push("CONFIRM_SO");

    // STEP 2: Issue Stock + Post COGS/Inventory JE (SERIALIZABLE)
    if (input.injectFailureAtStep === "ISSUE_STOCK") {
      throw new Error("Simulated failure at ISSUE_STOCK stage.");
    }
    const issueRes = await withTransaction(async (client) => {
      const sbRes = await client.query(
        `SELECT qty_on_hand, weighted_avg_cost, total_value
         FROM stock_balances
         WHERE organization_id = $1 AND warehouse_id = $2 AND item_id = $3
         FOR UPDATE`,
        [input.organizationId, input.warehouseId, input.itemId]
      );
      if (!sbRes.rows.length || Number(sbRes.rows[0].qty_on_hand) < input.quantity) {
        throw new Error("Insufficient stock on hand to fulfill sales order.");
      }
      const prevQty = Number(sbRes.rows[0].qty_on_hand);
      const avgCost = Number(sbRes.rows[0].weighted_avg_cost);
      const prevVal = Number(sbRes.rows[0].total_value);
      const cogs = Number((input.quantity * avgCost).toFixed(2));
      const newQty = Number((prevQty - input.quantity).toFixed(4));
      const newVal = Number(Math.max(0, prevVal - cogs).toFixed(2));

      await client.query(
        `UPDATE stock_balances
         SET qty_on_hand = $1, total_value = $2, version = version + 1, updated_at = NOW()
         WHERE organization_id = $3 AND warehouse_id = $4 AND item_id = $5`,
        [newQty, newVal, input.organizationId, input.warehouseId, input.itemId]
      );
      await client.query(
        `INSERT INTO stock_ledger (organization_id, warehouse_id, item_id, movement_type, reference_type, reference_id, quantity_delta, unit_cost, value_delta, running_qty, running_avg_cost, created_by)
         VALUES ($1,$2,$3,'SALES_ISSUE','SALES_ORDER',$4,$5,$6,$7,$8,$9,$10)`,
        [input.organizationId, input.warehouseId, input.itemId, soId, -input.quantity, avgCost, -cogs, newQty, avgCost, input.actorUserId]
      );

      const jeRes = await client.query(
        `INSERT INTO journal_entries (organization_id, branch_id, fiscal_period_id, entry_number, entry_date, source_module, source_document_id, description, status, created_by, posted_by)
         VALUES ($1,$2,$3,$4,CURRENT_DATE,'SALES',$5,$6,'DRAFT',$7,$7)
         RETURNING id`,
        [input.organizationId, input.branchId, input.fiscalPeriodId, `JE-COGS-${input.soNumber}`, soId, `COGS for ${input.soNumber}`, input.actorUserId]
      );
      const jeId = jeRes.rows[0].id as string;
      await client.query(
        `INSERT INTO journal_lines (journal_entry_id, line_number, account_id, debit_amount, credit_amount)
         VALUES ($1, 1, $2, $3, 0), ($1, 2, $4, 0, $3)`,
        [jeId, input.cogsAccountId, cogs, input.inventoryAccountId]
      );
      await client.query(`UPDATE journal_entries SET status = 'POSTED' WHERE id = $1`, [jeId]);
      await client.query(`UPDATE sales_orders SET status = 'FULFILLED' WHERE id = $1`, [soId]);
      return { jeId, cogs, avgCost };
    }, "SERIALIZABLE");

    cogsJournalId = issueRes.jeId;
    cogsTotal = issueRes.cogs;
    unitCostAtIssue = issueRes.avgCost;
    completedSteps.push("ISSUE_STOCK");

    // STEP 3: Post AR Invoice & Revenue JE
    if (input.injectFailureAtStep === "POST_AR_INVOICE") {
      throw new Error("Simulated failure at POST_AR_INVOICE stage.");
    }
    invoiceId = await withTransaction(async (client) => {
      const jeRes = await client.query(
        `INSERT INTO journal_entries (organization_id, branch_id, fiscal_period_id, entry_number, entry_date, source_module, source_document_id, description, status, created_by, posted_by)
         VALUES ($1,$2,$3,$4,CURRENT_DATE,'INVOICING',$5,$6,'DRAFT',$7,$7)
         RETURNING id`,
        [input.organizationId, input.branchId, input.fiscalPeriodId, `JE-AR-${input.invoiceNumber}`, soId, `AR Invoice ${input.invoiceNumber}`, input.actorUserId]
      );
      const arJeId = jeRes.rows[0].id as string;
      await client.query(
        `INSERT INTO journal_lines (journal_entry_id, line_number, account_id, debit_amount, credit_amount)
         VALUES ($1, 1, $2, $3, 0), ($1, 2, $4, 0, $3)`,
        [arJeId, input.arAccountId, revenueTotal, input.revenueAccountId]
      );
      await client.query(`UPDATE journal_entries SET status = 'POSTED' WHERE id = $1`, [arJeId]);

      const invRes = await client.query(
        `INSERT INTO invoices (organization_id, invoice_type, invoice_number, customer_id, sales_order_id, due_date, subtotal_amount, total_amount, status, journal_entry_id, created_by)
         VALUES ($1,'AR_CUSTOMER',$2,$3,$4,CURRENT_DATE + INTERVAL '30 days',$5,$5,'POSTED',$6,$7)
         RETURNING id`,
        [input.organizationId, input.invoiceNumber, input.customerId, soId, revenueTotal, arJeId, input.actorUserId]
      );
      await client.query(`UPDATE sales_orders SET status = 'INVOICED' WHERE id = $1`, [soId]);
      await client.query(
        `UPDATE workflow_sagas SET status = 'COMPLETED', current_step = 'DONE', completed_steps = $1::jsonb, updated_at = NOW() WHERE correlation_id = $2`,
        [JSON.stringify([...completedSteps, "POST_AR_INVOICE"]), correlationId]
      );
      return invRes.rows[0].id as string;
    });
    completedSteps.push("POST_AR_INVOICE");

    return { correlationId, status: "COMPLETED", completedSteps, compensationLog, soId, invoiceId, cogsTotal, revenueTotal };
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);

    await withTransaction(async (client) => {
      if (completedSteps.includes("ISSUE_STOCK") && soId && cogsJournalId) {
        await client.query(
          `UPDATE stock_balances
           SET qty_on_hand = qty_on_hand + $1, total_value = total_value + $2, version = version + 1, updated_at = NOW()
           WHERE organization_id = $3 AND warehouse_id = $4 AND item_id = $5`,
          [input.quantity, cogsTotal, input.organizationId, input.warehouseId, input.itemId]
        );
        await client.query(
          `INSERT INTO stock_ledger (organization_id, warehouse_id, item_id, movement_type, reference_type, reference_id, quantity_delta, unit_cost, value_delta, running_qty, running_avg_cost, created_by)
           VALUES ($1,$2,$3,'SALES_RETURN','SALES_ORDER',$4,$5,$6,$7,$5,$6,$8)`,
          [input.organizationId, input.warehouseId, input.itemId, soId, input.quantity, unitCostAtIssue, cogsTotal, input.actorUserId]
        );
        const revJe = await client.query(
          `INSERT INTO journal_entries (organization_id, branch_id, fiscal_period_id, entry_number, entry_date, source_module, reversal_of_id, description, status, created_by, posted_by)
           VALUES ($1,$2,$3,$4,CURRENT_DATE,'REVERSAL',$5,$6,'DRAFT',$7,$7)
           RETURNING id`,
          [input.organizationId, input.branchId, input.fiscalPeriodId, `JE-REV-COGS-${input.soNumber}`, cogsJournalId, `Reversal for ${input.soNumber}`, input.actorUserId]
        );
        const revJeId = revJe.rows[0].id as string;
        await client.query(
          `INSERT INTO journal_lines (journal_entry_id, line_number, account_id, debit_amount, credit_amount)
           VALUES ($1, 1, $2, $3, 0), ($1, 2, $4, 0, $3)`,
          [revJeId, input.inventoryAccountId, cogsTotal, input.cogsAccountId]
        );
        await client.query(`UPDATE journal_entries SET status = 'POSTED' WHERE id = $1`, [revJeId]);
        await client.query(`UPDATE journal_entries SET status = 'REVERSED' WHERE id = $1`, [cogsJournalId]);
        compensationLog.push(`RESTORED_STOCK_AND_REVERSED_COGS_JE:${revJeId}`);
      }
      if (completedSteps.includes("CONFIRM_SO") && soId) {
        await client.query(`UPDATE sales_orders SET status = 'CANCELLED' WHERE id = $1`, [soId]);
        compensationLog.push(`CANCELLED_SO:${soId}`);
      }
      await client.query(
        `UPDATE workflow_sagas SET status = 'COMPENSATED', completed_steps = $1::jsonb, compensation_log = $2::jsonb, error_message = $3, updated_at = NOW() WHERE correlation_id = $4`,
        [JSON.stringify(completedSteps), JSON.stringify(compensationLog), errorMsg, correlationId]
      );
    }, "SERIALIZABLE");

    return { correlationId, status: "COMPENSATED", completedSteps, compensationLog, soId, error: errorMsg };
  }
}
