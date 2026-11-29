import { Router } from "express";
import { z } from "zod";
import { pool, withTransaction } from "../db/pool";
import { authenticate, authorize } from "../middleware/security";
import { requireIdempotencyKey } from "../middleware/idempotency";
import { env } from "../config/env";
import { parseAndValidateAccountingCsv } from "./integrations/accountingImport";

export const domainRouters = Router();

// --- Vendors (CRUD & Status Transitions) ---
const VendorCreateSchema = z.object({
  vendorCode: z.string().min(2).max(32),
  name: z.string().min(2).max(160),
  taxId: z.string().max(64).optional(),
  paymentTerms: z.number().int().min(0).default(30),
  currency: z.string().length(3).default("USD"),
});

domainRouters.get("/vendors", authenticate, authorize({ moduleName: "procurement", action: "read" }), async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, vendor_code, name, tax_id, payment_terms, currency, status FROM vendors WHERE organization_id = $1 ORDER BY vendor_code ASC`,
      [req.auth!.organizationId]
    );
    res.json({ data: rows });
  } catch (err) {
    next(err);
  }
});

domainRouters.post("/vendors", authenticate, authorize({ moduleName: "procurement", action: "write" }), async (req, res, next) => {
  try {
    const parsed = VendorCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Invalid vendor payload.", requestId: req.requestId } });
    }
    const { vendorCode, name, taxId, paymentTerms, currency } = parsed.data;
    const { rows } = await pool.query(
      `INSERT INTO vendors (organization_id, vendor_code, name, tax_id, payment_terms, currency)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [req.auth!.organizationId, vendorCode, name, taxId ?? null, paymentTerms, currency]
    );
    return res.status(201).json({ data: rows[0] });
  } catch (err) {
    return next(err);
  }
});

// --- Sales Orders ---
domainRouters.get("/sales/orders", authenticate, authorize({ moduleName: "sales", action: "read" }), async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT so.id, so.so_number, c.name AS customer_name, so.total_amount, so.status, so.order_date
       FROM sales_orders so
       JOIN customers c ON c.id = so.customer_id
       WHERE so.organization_id = $1
       ORDER BY so.order_date DESC LIMIT 50`,
      [req.auth!.organizationId]
    );
    res.json({ data: rows });
  } catch (err) {
    next(err);
  }
});

// --- Invoices & Payments ---
domainRouters.get("/invoicing/invoices", authenticate, authorize({ moduleName: "invoicing", action: "read" }), async (req, res, next) => {
  try {
    const typeFilter = req.query.type === "AP_VENDOR" || req.query.type === "AR_CUSTOMER" ? req.query.type : null;
    const { rows } = await pool.query(
      `SELECT id, invoice_type, invoice_number, external_invoice_ref, total_amount, paid_amount, status, due_date
       FROM invoices
       WHERE organization_id = $1 AND ($2::text IS NULL OR invoice_type = $2)
       ORDER BY due_date ASC LIMIT 50`,
      [req.auth!.organizationId, typeFilter]
    );
    res.json({ data: rows });
  } catch (err) {
    next(err);
  }
});

domainRouters.post(
  "/payments",
  authenticate,
  authorize({ moduleName: "payments", action: "write" }),
  requireIdempotencyKey,
  async (req, res, next) => {
    try {
      const { invoiceId, paymentNumber, direction, amount, paymentMethod } = req.body;
      const result = await withTransaction(async (client) => {
        const inv = await client.query(
          `SELECT id, total_amount, paid_amount, status FROM invoices WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
          [invoiceId, req.auth!.organizationId]
        );
        if (!inv.rows.length || inv.rows[0].status === "VOIDED") {
          throw Object.assign(new Error("Invoice not found or voided."), { statusCode: 404, code: "INVOICE_NOT_FOUND" });
        }
        const remaining = Number((Number(inv.rows[0].total_amount) - Number(inv.rows[0].paid_amount)).toFixed(2));
        if (Number(amount) <= 0 || Number(amount) > remaining) {
          throw Object.assign(new Error(`Payment amount exceeds remaining balance (${remaining}).`), { statusCode: 422, code: "OVERPAYMENT_BLOCKED" });
        }
        const newPaid = Number((Number(inv.rows[0].paid_amount) + Number(amount)).toFixed(2));
        const newStatus = newPaid >= Number(inv.rows[0].total_amount) ? "PAID" : "PARTIALLY_PAID";
        const pmt = await client.query(
          `INSERT INTO payments (organization_id, payment_number, direction, invoice_id, amount, payment_method, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
          [req.auth!.organizationId, paymentNumber, direction, invoiceId, amount, paymentMethod, req.auth!.userId]
        );
        await client.query(`UPDATE invoices SET paid_amount = $1, status = $2, version = version + 1 WHERE id = $3`, [newPaid, newStatus, invoiceId]);
        return pmt.rows[0];
      }, "SERIALIZABLE");
      res.status(201).json({ data: result });
    } catch (err) {
      next(err);
    }
  }
);

// --- Approvals Queue ---
domainRouters.get("/approvals/queue", authenticate, authorize({ moduleName: "approvals", action: "read" }), async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, document_type, document_id, amount, status, created_at
       FROM approval_requests
       WHERE organization_id = $1 AND status = 'PENDING'
       ORDER BY created_at ASC`,
      [req.auth!.organizationId]
    );
    res.json({ data: rows });
  } catch (err) {
    next(err);
  }
});

// --- Accounting CSV Batch Import & DLQ Replay (Assessment 08) ---
domainRouters.post("/integrations/accounting-import", authenticate, authorize({ moduleName: "finance", action: "write" }), (req, res) => {
  const csv = String(req.body?.csv ?? "");
  const report = parseAndValidateAccountingCsv(csv);
  const status = report.quarantinedEntries.length > 0 && report.acceptedEntries.length === 0 ? 422 : 200;
  res.status(status).json({ data: report });
});

domainRouters.post("/integrations/dlq/replay", authenticate, authorize({ moduleName: "audit", action: "write" }), async (req, res, next) => {
  try {
    const { rowCount } = await pool.query(
      `UPDATE outbox_events SET status = 'PENDING', attempts = 0, next_retry_at = NOW()
       WHERE organization_id = $1 AND status = 'DEAD_LETTER'`,
      [req.auth!.organizationId]
    );
    res.json({ data: { replayedCount: rowCount ?? 0 } });
  } catch (err) {
    next(err);
  }
});

// --- Consolidated Reporting Proxy to Python FastAPI Service (Assessment 06) ---
domainRouters.post("/reporting/consolidated", authenticate, authorize({ moduleName: "reporting", action: "read" }), async (req, res, next) => {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(`${env.FINANCE_SERVICE_URL}/api/v1/reports/consolidated`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Internal-Token": env.INTERNAL_SERVICE_TOKEN,
        "X-Request-Id": req.requestId,
      },
      body: JSON.stringify(req.body),
      signal: controller.signal,
    });
    clearTimeout(timer);
    const data = await resp.json();
    res.status(resp.status).json({ data });
  } catch (err) {
    next(err);
  }
});
