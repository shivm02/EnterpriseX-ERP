/**
 * EnterpriseX Core ERP Domain Invariants, O2C/P2P Sagas, Idempotency & Accounting Import Tests
 * Executable directly via: node --test tests/unit/domain-invariants.test.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

// --- 1. RBAC / ABAC & Approval Limit Engine (Assessment 04) ---
function checkAuthorization(auth, req) {
  if (req.organizationId && req.organizationId !== auth.organizationId) {
    return { allowed: false, code: "CROSS_TENANT_DENIED" };
  }
  if (auth.role === "erp_admin") return { allowed: true };

  const scope = auth.scopes.find(
    (s) =>
      (s.moduleName === "*" || s.moduleName === req.moduleName) &&
      ((req.action === "read" && s.canRead) ||
        (req.action === "write" && s.canWrite) ||
        (req.action === "approve" && s.canApprove)) &&
      (!req.warehouseId || !s.warehouseId || s.warehouseId === req.warehouseId) &&
      (!req.departmentId || !s.departmentId || s.departmentId === req.departmentId)
  );
  if (!scope) return { allowed: false, code: "FORBIDDEN" };

  if (req.action === "approve" && req.documentType && typeof req.amount === "number") {
    const limit = auth.approvalLimits[req.documentType] ?? 0;
    if (req.amount > limit) return { allowed: false, code: "APPROVAL_LIMIT_EXCEEDED" };
  }
  return { allowed: true };
}

test("Assessment 04: Enforces cross-tenant isolation, warehouse scoping, and monetary approval limits", () => {
  const manager = {
    organizationId: "org-1",
    role: "department_manager",
    scopes: [{ moduleName: "procurement", departmentId: "dept-proc", canRead: true, canWrite: true, canApprove: true }],
    approvalLimits: { PURCHASE_ORDER: 25000 },
  };
  assert.equal(checkAuthorization(manager, { organizationId: "org-2", moduleName: "procurement", action: "read" }).code, "CROSS_TENANT_DENIED");
  assert.equal(checkAuthorization(manager, { organizationId: "org-1", moduleName: "procurement", departmentId: "dept-proc", action: "approve", documentType: "PURCHASE_ORDER", amount: 24999.99 }).allowed, true);
  assert.equal(checkAuthorization(manager, { organizationId: "org-1", moduleName: "procurement", departmentId: "dept-proc", action: "approve", documentType: "PURCHASE_ORDER", amount: 25000.01 }).code, "APPROVAL_LIMIT_EXCEEDED");
  assert.equal(checkAuthorization(manager, { organizationId: "org-1", moduleName: "procurement", departmentId: "dept-other", action: "approve", documentType: "PURCHASE_ORDER", amount: 500 }).code, "FORBIDDEN");
});

// --- 2. Weighted-Average Stock Valuation (Assessment 03 & 12) ---
function applyStockReceipt(state, qty, unitCost) {
  const receiptVal = Number((qty * unitCost).toFixed(2));
  const newQty = Number((state.qty + qty).toFixed(4));
  const newVal = Number((state.value + receiptVal).toFixed(2));
  const newAvg = Number((newVal / newQty).toFixed(4));
  return { qty: newQty, value: newVal, avgCost: newAvg, version: state.version + 1 };
}

test("Assessment 12: Weighted-average inventory valuation remains exact across multiple receipts", () => {
  let sb = { qty: 0, value: 0, avgCost: 0, version: 1 };
  sb = applyStockReceipt(sb, 10, 100.0);
  sb = applyStockReceipt(sb, 10, 150.0);
  assert.equal(sb.qty, 20);
  assert.equal(sb.value, 2500);
  assert.equal(sb.avgCost, 125);
  assert.equal(sb.version, 3);
});

// --- 3. P2P Saga & Compensation (Assessment 07 & Capstone) ---
function runSimulatedP2PSaga({ failAtStep = null, existingApRefs = new Set() } = {}) {
  const ledger = [];
  const stock = { qty: 0, value: 0 };
  const po = { status: "DRAFT" };
  const invoice = { status: null, ref: "VEND-INV-777" };
  const completed = [];
  const compensationLog = [];

  try {
    if (failAtStep === "APPROVE_PO") throw new Error("PO approval failed");
    po.status = "APPROVED";
    completed.push("APPROVE_PO");

    if (failAtStep === "POST_GRN_STOCK") throw new Error("Warehouse stock lock timeout");
    stock.qty += 10;
    stock.value += 2000;
    ledger.push({ entry: "JE-GRN", debit: 2000, credit: 2000, status: "POSTED" });
    po.status = "RECEIVED";
    completed.push("POST_GRN_STOCK");

    if (existingApRefs.has(invoice.ref)) throw new Error("DUPLICATE_INVOICE_POSTING");
    if (failAtStep === "MATCH_INVOICE") throw new Error("3-way match quantity mismatch");
    existingApRefs.add(invoice.ref);
    invoice.status = "MATCHED";
    completed.push("MATCH_INVOICE");

    if (failAtStep === "POST_JOURNAL") throw new Error("GL fiscal period closed");
    ledger.push({ entry: "JE-AP", debit: 2000, credit: 2000, status: "POSTED" });
    invoice.status = "POSTED";
    po.status = "BILLED";
    completed.push("POST_JOURNAL");

    return { status: "COMPLETED", po, stock, invoice, ledger, compensationLog };
  } catch (err) {
    if (completed.includes("MATCH_INVOICE")) {
      invoice.status = "VOIDED";
      existingApRefs.delete(invoice.ref);
      compensationLog.push("VOIDED_INVOICE");
    }
    if (completed.includes("POST_GRN_STOCK")) {
      stock.qty -= 10;
      stock.value -= 2000;
      ledger[0].status = "REVERSED";
      ledger.push({ entry: "JE-GRN-REV", debit: 2000, credit: 2000, status: "POSTED" });
      compensationLog.push("REVERSED_STOCK_AND_JE");
    }
    if (completed.includes("APPROVE_PO")) {
      po.status = "CANCELLED";
      compensationLog.push("CANCELLED_PO");
    }
    return { status: "COMPENSATED", error: err.message, po, stock, invoice, ledger, compensationLog };
  }
}

test("Capstone & Assessment 07: P2P Saga commits cleanly and compensates fully on failure or duplicate AP invoice", () => {
  const ok = runSimulatedP2PSaga();
  assert.equal(ok.status, "COMPLETED");
  assert.equal(ok.po.status, "BILLED");
  assert.equal(ok.stock.qty, 10);

  const rolledBack = runSimulatedP2PSaga({ failAtStep: "POST_JOURNAL" });
  assert.equal(rolledBack.status, "COMPENSATED");
  assert.equal(rolledBack.stock.qty, 0);
  assert.equal(rolledBack.invoice.status, "VOIDED");
  assert.equal(rolledBack.po.status, "CANCELLED");
  assert.deepEqual(rolledBack.compensationLog, ["VOIDED_INVOICE", "REVERSED_STOCK_AND_JE", "CANCELLED_PO"]);

  const dup = runSimulatedP2PSaga({ existingApRefs: new Set(["VEND-INV-777"]) });
  assert.equal(dup.status, "COMPENSATED");
  assert.equal(dup.error, "DUPLICATE_INVOICE_POSTING");
  assert.equal(dup.stock.qty, 0);
});

// --- 4. Order-to-Cash (O2C) Saga & Compensation (Assessment 07 & 12) ---
function runSimulatedO2CSaga({ initialQty = 10, avgCost = 125, orderQty = 4, unitPrice = 250, creditLimit = 5000, failAtStep = null } = {}) {
  const stock = { qty: initialQty, value: initialQty * avgCost };
  const so = { status: "DRAFT" };
  const ledger = [];
  const completed = [];
  const compensationLog = [];
  const revenue = orderQty * unitPrice;
  const cogs = orderQty * avgCost;

  try {
    if (revenue > creditLimit) throw new Error("CREDIT_LIMIT_EXCEEDED");
    so.status = "CONFIRMED";
    completed.push("CONFIRM_SO");

    if (stock.qty < orderQty) throw new Error("INSUFFICIENT_STOCK");
    stock.qty -= orderQty;
    stock.value -= cogs;
    ledger.push({ entry: "JE-COGS", debit: cogs, credit: cogs, status: "POSTED" });
    so.status = "FULFILLED";
    completed.push("ISSUE_STOCK");

    if (failAtStep === "POST_AR_INVOICE") throw new Error("AR_POSTING_FAILED");
    ledger.push({ entry: "JE-AR", debit: revenue, credit: revenue, status: "POSTED" });
    so.status = "INVOICED";
    completed.push("POST_AR_INVOICE");

    return { status: "COMPLETED", so, stock, ledger, revenue, cogs };
  } catch (err) {
    if (completed.includes("ISSUE_STOCK")) {
      stock.qty += orderQty;
      stock.value += cogs;
      ledger[0].status = "REVERSED";
      ledger.push({ entry: "JE-COGS-REV", debit: cogs, credit: cogs, status: "POSTED" });
      compensationLog.push("RESTORED_STOCK_AND_REVERSED_COGS_JE");
    }
    if (completed.includes("CONFIRM_SO")) {
      so.status = "CANCELLED";
      compensationLog.push("CANCELLED_SO");
    }
    return { status: "COMPENSATED", error: err.message, so, stock, ledger, compensationLog };
  }
}

test("Assessment 07 & 12: O2C Saga enforces credit limits, prevents negative stock, and restores stock on AR failure", () => {
  const ok = runSimulatedO2CSaga();
  assert.equal(ok.status, "COMPLETED");
  assert.equal(ok.stock.qty, 6);
  assert.equal(ok.revenue, 1000);
  assert.equal(ok.cogs, 500);

  const comp = runSimulatedO2CSaga({ failAtStep: "POST_AR_INVOICE" });
  assert.equal(comp.status, "COMPENSATED");
  assert.equal(comp.stock.qty, 10);
  assert.equal(comp.so.status, "CANCELLED");

  const noStock = runSimulatedO2CSaga({ initialQty: 2, orderQty: 5 });
  assert.equal(noStock.status, "COMPENSATED");
  assert.equal(noStock.error, "INSUFFICIENT_STOCK");
  assert.equal(noStock.stock.qty, 2);
});

// --- 5. Idempotency-Key Replay vs Conflict (Assessment 02 & 08) ---
test("Assessment 02 & 08: Idempotency store replays matching payloads and rejects mismatched payloads with 409", () => {
  const store = new Map();
  const handle = (key, body) => {
    const hash = crypto.createHash("sha256").update(JSON.stringify(body)).digest("hex");
    if (store.has(key)) {
      const saved = store.get(key);
      if (saved.hash !== hash) return { status: 409, code: "IDEMPOTENCY_CONFLICT" };
      return { status: 201, replay: true, body: saved.body };
    }
    const resp = { id: "pmt-1", amount: body.amount };
    store.set(key, { hash, body: resp });
    return { status: 201, replay: false, body: resp };
  };

  const r1 = handle("idem-key-0001", { amount: 500 });
  const r2 = handle("idem-key-0001", { amount: 500 });
  const r3 = handle("idem-key-0001", { amount: 999 });
  assert.equal(r1.replay, false);
  assert.equal(r2.replay, true);
  assert.equal(r3.status, 409);
  assert.equal(r3.code, "IDEMPOTENCY_CONFLICT");
});

// --- 6. Accounting CSV Batch Import Quarantine & HMAC Webhook (Assessment 08) ---
test("Assessment 08: Accounting CSV import accepts balanced entries, quarantines imbalanced entries, and verifies HMAC webhooks", () => {
  const csv = [
    "entry_number,account_code,debit,credit,description",
    "JE-OK,1000,500,0,Cash receipt",
    "JE-OK,4000,0,500,Revenue",
    "JE-BAD,1000,500,0,Unbalanced debit",
    "JE-BAD,4000,0,400,Short credit",
  ].join("\n");

  const lines = csv.split("\n").slice(1).map((l) => l.split(","));
  const grouped = new Map();
  for (const [entry, acct, d, c] of lines) {
    const arr = grouped.get(entry) ?? [];
    arr.push({ acct, d: Number(d), c: Number(c) });
    grouped.set(entry, arr);
  }
  const accepted = [];
  const quarantined = [];
  for (const [entry, rows] of grouped.entries()) {
    const sd = rows.reduce((a, r) => a + r.d, 0);
    const sc = rows.reduce((a, r) => a + r.c, 0);
    if (sd === sc && rows.length >= 2) accepted.push(entry);
    else quarantined.push(entry);
  }
  assert.deepEqual(accepted, ["JE-OK"]);
  assert.deepEqual(quarantined, ["JE-BAD"]);

  const secret = "test-webhook-secret";
  const body = JSON.stringify({ poNumber: "PO-001", ack: "CONFIRMED" });
  const sig = crypto.createHmac("sha256", secret).update(body).digest("hex");
  const verify = (raw, providedHex) => {
    const expected = crypto.createHmac("sha256", secret).update(raw).digest("hex");
    const a = Buffer.from(expected, "hex");
    const b = Buffer.from(providedHex, "hex");
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  };
  assert.equal(verify(body, sig), true);
  assert.equal(verify(body + " ", sig), false);
});
