"use client";

import React from "react";
import { PermissionGate } from "@/components/PermissionGate";
import { DataTable } from "@/components/DataTable";

const STOCK = [
  { id: "s1", warehouse: "WH-MAIN", sku: "SKU-SRV-01", name: "Enterprise Rack Server Unit", qty: "40", avgCost: "$4,500.00", totalValue: "$180,000.00" },
  { id: "s2", warehouse: "WH-MAIN", sku: "SKU-SW-48P", name: "48-Port Managed Core Switch", qty: "100", avgCost: "$1,400.00", totalValue: "$140,000.00" },
];

export default function InventoryPage() {
  return (
    <PermissionGate allowedRoles={["erp_admin", "warehouse_operator", "procurement_officer"]}>
      <section className="space-y-6">
        <header>
          <h2 className="text-2xl font-bold tracking-tight">Inventory &amp; Goods Receipt (GRN)</h2>
          <p className="text-sm text-slate-600">Real-time weighted-average stock valuation reconciled against GL Control Account 1400.</p>
        </header>

        <DataTable
          title="Warehouse Stock Valuation"
          rows={STOCK}
          searchPlaceholder="Filter SKU or warehouse..."
          columns={[
            { key: "warehouse", header: "Warehouse" },
            { key: "sku", header: "SKU" },
            { key: "name", header: "Item Name" },
            { key: "qty", header: "Qty On Hand", align: "right" },
            { key: "avgCost", header: "Weighted Avg Cost", align: "right" },
            { key: "totalValue", header: "Total Value", align: "right" },
          ]}
        />
      </section>
    </PermissionGate>
  );
}
