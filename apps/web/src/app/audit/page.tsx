"use client";

import React from "react";
import { PermissionGate } from "@/components/PermissionGate";
import { DataTable } from "@/components/DataTable";
import { StatusBadge } from "@/components/StatusBadge";

const AUDIT_EVENTS = [
  { id: "a1", ts: "2026-11-29 17:10:02", module: "procurement", action: "PO_APPROVED", entity: "PO-2026-0041", status: "COMPLETED" },
  { id: "a2", ts: "2026-11-29 17:10:03", module: "inventory", action: "GRN_STOCK_POSTED", entity: "GRN-2026-0041", status: "COMPLETED" },
  { id: "a3", ts: "2026-11-29 17:12:18", module: "workflows", action: "P2P_SAGA_COMPENSATED", entity: "p2p-sim-991", status: "COMPENSATED" },
];

export default function AuditPage() {
  return (
    <PermissionGate allowedRoles={["erp_admin", "finance_officer"]}>
      <section className="space-y-6">
        <header>
          <h2 className="text-2xl font-bold tracking-tight">Immutable Audit Trail &amp; Incident Diagnostics</h2>
          <p className="text-sm text-slate-600">Append-only audit log enforced by PostgreSQL trigger trg_audit_logs_immutable.</p>
        </header>

        <DataTable
          title="Recent Immutable Audit Events"
          rows={AUDIT_EVENTS}
          searchPlaceholder="Filter action, module, or entity..."
          columns={[
            { key: "ts", header: "Timestamp (UTC)" },
            { key: "module", header: "Module" },
            { key: "action", header: "Action" },
            { key: "entity", header: "Entity" },
            { key: "status", header: "Outcome", render: (r) => <StatusBadge status={r.status} /> },
          ]}
        />
      </section>
    </PermissionGate>
  );
}
