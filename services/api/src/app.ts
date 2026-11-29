import express from "express";
import cors from "cors";
import helmet from "helmet";
import { env } from "./config/env";
import { pool } from "./db/pool";
import { authenticate, authorize, requestIdMiddleware, safeErrorHandler } from "./middleware/security";
import { requireIdempotencyKey } from "./middleware/idempotency";
import { authRouter } from "./modules/auth/router";
import { domainRouters } from "./modules/domainRouters";
import { executePurchaseToPaySaga } from "./modules/workflows/p2pSaga";
import { executeOrderToCashSaga } from "./modules/workflows/o2cSaga";
import { integrations, verifyVendorWebhookSignature } from "./modules/integrations/adapters";

export function createApp() {
  const app = express();
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ALLOWED_ORIGINS.split(","), credentials: true }));
  app.use(express.json({ limit: "2mb" }));
  app.use(requestIdMiddleware);

  const metrics = { requestsTotal: 0, errorsTotal: 0 };
  app.use((_req, _res, next) => {
    metrics.requestsTotal += 1;
    next();
  });

  // --- Health, Readiness & Metrics ---
  app.get("/health/live", (_req, res) => res.json({ status: "ok", service: "enterprisex-api" }));
  app.get("/health/ready", async (_req, res) => {
    try {
      await pool.query("SELECT 1");
      res.json({ status: "ready", db: "connected" });
    } catch {
      res.status(503).json({ status: "not_ready", db: "disconnected" });
    }
  });
  app.get("/metrics", (_req, res) => res.json(metrics));

  // --- Auth & Domain Module Routers (Assessment 02) ---
  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1", domainRouters);

  // --- Finance: Chart of Accounts ---
  app.get(
    "/api/v1/finance/accounts",
    authenticate,
    authorize({ moduleName: "finance", action: "read" }),
    async (req, res, next) => {
      try {
        const limit = Math.min(Number(req.query.limit ?? 50), 200);
        const offset = Math.max(Number(req.query.offset ?? 0), 0);
        const { rows } = await pool.query(
          `SELECT id, account_code, account_name, account_type, normal_balance, is_active
           FROM chart_of_accounts
           WHERE organization_id = $1
           ORDER BY account_code ASC
           LIMIT $2 OFFSET $3`,
          [req.auth!.organizationId, limit, offset]
        );
        res.json({ data: rows, pagination: { limit, offset, count: rows.length } });
      } catch (err) {
        next(err);
      }
    }
  );

  // --- Procurement: Purchase Orders ---
  app.get(
    "/api/v1/procurement/purchase-orders",
    authenticate,
    authorize({ moduleName: "procurement", action: "read" }),
    async (req, res, next) => {
      try {
        const { rows } = await pool.query(
          `SELECT id, po_number, vendor_id, total_amount, status, order_date
           FROM purchase_orders
           WHERE organization_id = $1
           ORDER BY order_date DESC
           LIMIT 50`,
          [req.auth!.organizationId]
        );
        res.json({ data: rows });
      } catch (err) {
        next(err);
      }
    }
  );

  // --- Workflows: Purchase-to-Pay & Order-to-Cash Sagas (Assessment 07 & Capstone) ---
  app.post(
    "/api/v1/workflows/p2p",
    authenticate,
    requireIdempotencyKey,
    authorize({
      moduleName: "procurement",
      action: "approve",
      documentType: "PURCHASE_ORDER",
      getResourceScope: (req) => ({
        organizationId: req.body.organizationId,
        branchId: req.body.branchId,
        departmentId: req.body.departmentId,
        warehouseId: req.body.warehouseId,
        amount: Number(req.body.quantity ?? 0) * Number(req.body.unitCost ?? 0),
      }),
    }),
    async (req, res, next) => {
      try {
        const result = await executePurchaseToPaySaga({
          ...req.body,
          organizationId: req.auth!.organizationId,
          actorUserId: req.auth!.userId,
          requestId: req.requestId,
        });
        res.status(result.status === "COMPLETED" ? 201 : 409).json({ data: result });
      } catch (err) {
        next(err);
      }
    }
  );

  app.post(
    "/api/v1/workflows/o2c",
    authenticate,
    requireIdempotencyKey,
    authorize({
      moduleName: "sales",
      action: "write",
      getResourceScope: (req) => ({
        organizationId: req.body.organizationId,
        branchId: req.body.branchId,
        warehouseId: req.body.warehouseId,
      }),
    }),
    async (req, res, next) => {
      try {
        const result = await executeOrderToCashSaga({
          ...req.body,
          organizationId: req.auth!.organizationId,
          actorUserId: req.auth!.userId,
          requestId: req.requestId,
        });
        res.status(result.status === "COMPLETED" ? 201 : 409).json({ data: result });
      } catch (err) {
        next(err);
      }
    }
  );

  // --- Inventory: Stock Valuation Summary ---
  app.get(
    "/api/v1/inventory/valuation",
    authenticate,
    authorize({ moduleName: "inventory", action: "read" }),
    async (req, res, next) => {
      try {
        const { rows } = await pool.query(
          `SELECT warehouse_code, sku, item_name, qty_on_hand, weighted_avg_cost, total_value
           FROM vw_inventory_valuation
           WHERE organization_id = $1`,
          [req.auth!.organizationId]
        );
        res.json({ data: rows });
      } catch (err) {
        next(err);
      }
    }
  );

  // --- Integrations: Vendor EDI Webhook with HMAC Verification (Assessment 08) ---
  app.post("/api/v1/integrations/vendor-webhook", (req, res) => {
    const signature = String(req.headers["x-vendor-signature"] ?? "");
    const raw = JSON.stringify(req.body ?? {});
    if (!signature || !verifyVendorWebhookSignature(raw, signature)) {
      return res.status(401).json({
        error: { code: "INVALID_WEBHOOK_SIGNATURE", message: "Webhook signature verification failed.", requestId: req.requestId },
      });
    }
    return res.status(202).json({ status: "accepted", requestId: req.requestId });
  });

  app.post(
    "/api/v1/integrations/dispatch-po",
    authenticate,
    authorize({ moduleName: "procurement", action: "write" }),
    async (req, res, next) => {
      try {
        const ack = await integrations.dispatchVendorPo(
          req.body.vendorCode,
          req.body.poNumber,
          Number(req.body.totalAmount)
        );
        res.json({ data: ack });
      } catch (err) {
        next(err);
      }
    }
  );

  // --- Audit Trail ---
  app.get(
    "/api/v1/audit/logs",
    authenticate,
    authorize({ moduleName: "audit", action: "read" }),
    async (req, res, next) => {
      try {
        const { rows } = await pool.query(
          `SELECT id, actor_user_id, module_name, entity_type, entity_id, action, created_at
           FROM audit_logs
           WHERE organization_id = $1
           ORDER BY created_at DESC
           LIMIT 100`,
          [req.auth!.organizationId]
        );
        res.json({ data: rows });
      } catch (err) {
        next(err);
      }
    }
  );

  app.use(safeErrorHandler);
  return app;
}
