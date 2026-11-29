"use client";

import React from "react";
import { PermissionGate } from "@/components/PermissionGate";
import { DataTable } from "@/components/DataTable";
import { StatusBadge } from "@/components/StatusBadge";

const ACCOUNTS = [
  { id: "1000", code: "1000", name: "Cash & Operating Bank", type: "ASSET", normal: "DEBIT", balance: "$490,000.00", status: "ACTIVE" },
  { id: "1200", code: "1200", name: "Accounts Receivable", type: "ASSET", normal: "DEBIT", balance: "$185,000.00", status: "ACTIVE" },
  { id: "1400", code: "1400", name: "Inventory Asset (Control)", type: "ASSET", normal: "DEBIT", balance: "$320,000.00", status: "ACTIVE" },
  { id: "2000", code: "2000", name: "Accounts Payable", type: "LIABILITY", normal: "CREDIT", balance: "$112,000.00", status: "ACTIVE" },
  { id: "2100", code: "2100", name: "GRNI Accrued Liabilities", type: "LIABILITY", normal: "CREDIT", balance: "$0.00", status: "ACTIVE" },
  { id: "4000", code: "4000", name: "Product Sales Revenue", type: "REVENUE", normal: "CREDIT", balance: "$1,250,000.00", status: "ACTIVE" },
  { id: "5000", code: "5000", name: "Cost of Goods Sold", type: "EXPENSE", normal: "DEBIT", balance: "$710,000.00", status: "ACTIVE" },
];

export default function FinancePage() {
  return (
    <PermissionGate allowedRoles={["erp_admin", "finance_officer"]}>
      <section className="space-y-6">
        <header className="flex items-end justify-between">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Finance &amp; General Ledger</h2>
            <p className="text-sm text-slate-600">Chart of Accounts, Fiscal Periods, and Deterministic Trial Balance.</p>
          </div>
          <StatusBadge status="OPEN" />
        </header>

        <DataTable
          title="Chart of Accounts (EX-CORP)"
          rows={ACCOUNTS}
          searchPlaceholder="Search account code or name..."
          columns={[
            { key: "code", header: "Code" },
            { key: "name", header: "Account Name" },
            { key: "type", header: "Type" },
            { key: "normal", header: "Normal" },
            { key: "balance", header: "Net Balance", align: "right" },
            { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} /> },
          ]}
        />
      </section>
    </PermissionGate>
  );
}
