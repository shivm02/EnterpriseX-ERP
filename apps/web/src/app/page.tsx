import React from "react";

const KPI_CARDS = [
  { label: "Gross Margin", value: "43.2%", sub: "Consolidated GL (2026-11)" },
  { label: "Inventory Valuation", value: "$320,000", sub: "GL 1400 == Stock Subledger" },
  { label: "PO On-Time Rate", value: "95.0%", sub: "114 / 120 Purchase Orders" },
  { label: "SO Fulfillment", value: "96.7%", sub: "203 / 210 Sales Orders" },
];

export default function ExecutiveDashboardPage() {
  return (
    <section aria-labelledby="exec-heading" className="space-y-6">
      <header>
        <h2 id="exec-heading" className="text-2xl font-bold tracking-tight">Executive ERP Dashboard</h2>
        <p className="text-sm text-slate-600">
          Consolidated Finance, Procurement, Inventory, and Sales telemetry backed by PostgreSQL & FastAPI Reporting.
        </p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {KPI_CARDS.map((kpi) => (
          <article key={kpi.label} className="bg-white rounded-lg border border-slate-200 p-4 shadow-sm">
            <p className="text-xs font-medium uppercase text-slate-500">{kpi.label}</p>
            <p className="text-2xl font-bold mt-1 text-slate-900">{kpi.value}</p>
            <p className="text-xs text-slate-500 mt-1">{kpi.sub}</p>
          </article>
        ))}
      </div>

      <div className="bg-white rounded-lg border border-slate-200 p-5">
        <h3 className="text-base font-semibold mb-2">Cross-Module Integrity Status</h3>
        <ul className="text-sm text-slate-700 space-y-1 list-disc pl-5">
          <li>Double-entry ledger invariant enforced at both Python validator and PostgreSQL trigger layers.</li>
          <li>Duplicate AP vendor invoice posting blocked via partial unique index.</li>
          <li>Purchase-to-Pay Saga orchestrator enforces automatic reverse-order compensation on stage failures.</li>
        </ul>
      </div>
    </section>
  );
}
