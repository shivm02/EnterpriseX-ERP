"use client";

import React from "react";
import { PermissionGate } from "@/components/PermissionGate";
import { DataTable } from "@/components/DataTable";
import { StatusBadge } from "@/components/StatusBadge";

const VENDORS = [
  { id: "v1", code: "VEND-001", name: "Apex Industrial Supply Co.", terms: "Net 30", edi: "Mock EDI Active", status: "ACTIVE" },
  { id: "v2", code: "VEND-002", name: "Global Components Ltd.", terms: "Net 45", edi: "HMAC Webhook Ready", status: "ACTIVE" },
];

export default function VendorsPage() {
  return (
    <PermissionGate allowedRoles={["erp_admin", "procurement_officer"]}>
      <section className="space-y-6">
        <header>
          <h2 className="text-2xl font-bold tracking-tight">Vendors &amp; EDI Integrations</h2>
          <p className="text-sm text-slate-600">Supplier master data, payment terms, and HMAC-verified EDI sandbox status.</p>
        </header>

        <DataTable
          title="Approved Vendor Directory"
          rows={VENDORS}
          searchPlaceholder="Filter vendor code or name..."
          columns={[
            { key: "code", header: "Vendor Code" },
            { key: "name", header: "Name" },
            { key: "terms", header: "Payment Terms" },
            { key: "edi", header: "Integration" },
            { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} /> },
          ]}
        />
      </section>
    </PermissionGate>
  );
}
