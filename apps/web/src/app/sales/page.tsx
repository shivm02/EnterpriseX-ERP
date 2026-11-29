"use client";

import React from "react";
import { PermissionGate } from "@/components/PermissionGate";
import { DataTable } from "@/components/DataTable";
import { StatusBadge } from "@/components/StatusBadge";

const SALES_ORDERS = [
  { id: "so-1", soNumber: "SO-2026-0101", customer: "Meridian Cloud Systems", total: "$68,000.00", invoice: "AR-2026-0101", status: "INVOICED" },
  { id: "so-2", soNumber: "SO-2026-0102", customer: "Meridian Cloud Systems", total: "$31,500.00", invoice: "AR-2026-0102", status: "PAID" },
];

export default function SalesPage() {
  return (
    <PermissionGate allowedRoles={["erp_admin", "sales_user", "finance_officer"]}>
      <section className="space-y-6">
        <header>
          <h2 className="text-2xl font-bold tracking-tight">Sales &amp; Order-to-Cash (O2C)</h2>
          <p className="text-sm text-slate-600">Customer credit-checked sales orders, COGS posting, AR invoicing, and settlements.</p>
        </header>

        <DataTable
          title="Sales Orders & AR Invoices"
          rows={SALES_ORDERS}
          searchPlaceholder="Filter SO number or customer..."
          columns={[
            { key: "soNumber", header: "SO Number" },
            { key: "customer", header: "Customer" },
            { key: "invoice", header: "AR Invoice" },
            { key: "total", header: "Total Amount", align: "right" },
            { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} /> },
          ]}
        />
      </section>
    </PermissionGate>
  );
}
