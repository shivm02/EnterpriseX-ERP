"use client";

import React from "react";
import { PermissionGate } from "@/components/PermissionGate";
import { DataTable } from "@/components/DataTable";
import { StatusBadge } from "@/components/StatusBadge";

const PURCHASE_ORDERS = [
  { id: "po-1", poNumber: "PO-2026-0041", vendor: "Apex Industrial Supply Co.", warehouse: "WH-MAIN", total: "$24,500.00", status: "BILLED" },
  { id: "po-2", poNumber: "PO-2026-0042", vendor: "Global Components Ltd.", warehouse: "WH-MAIN", total: "$18,200.00", status: "PENDING_APPROVAL" },
  { id: "po-3", poNumber: "PO-2026-0043", vendor: "Apex Industrial Supply Co.", warehouse: "WH-APAC", total: "$42,000.00", status: "APPROVED" },
];

export default function ProcurementPage() {
  return (
    <PermissionGate allowedRoles={["erp_admin", "procurement_officer", "department_manager"]}>
      <section className="space-y-6">
        <header>
          <h2 className="text-2xl font-bold tracking-tight">Procurement &amp; Purchase-to-Pay</h2>
          <p className="text-sm text-slate-600">Purchase orders, 3-way match status, and transactional Saga orchestration.</p>
        </header>

        <DataTable
          title="Purchase Orders"
          rows={PURCHASE_ORDERS}
          searchPlaceholder="Filter PO number or vendor..."
          columns={[
            { key: "poNumber", header: "PO Number" },
            { key: "vendor", header: "Vendor" },
            { key: "warehouse", header: "Warehouse" },
            { key: "total", header: "Total Amount", align: "right" },
            { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} /> },
          ]}
        />
      </section>
    </PermissionGate>
  );
}
