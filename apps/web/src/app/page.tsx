"use client";

import React from "react";
import { PermissionGate } from "@/components/PermissionGate";
import { StatusBadge } from "@/components/StatusBadge";

const KPI_CARDS = [
  { label: "Gross Margin", value: "43.2%", sub: "Revenue $1.25M · COGS $710K", accent: "text-emerald-600" },
  { label: "Inventory Valuation", value: "$320,000", sub: "GL 1400 == Stock Subledger", accent: "text-teal-700" },
  { label: "PO On-Time Rate", value: "95.0%", sub: "114 / 120 Purchase Orders", accent: "text-sky-700" },
  { label: "SO Fulfillment", value: "96.7%", sub: "203 / 210 Sales Orders · DSO 4.4d", accent: "text-indigo-700" },
];

const PIPELINE_STEPS = [
  { step: "1. PO Approval", status: "APPROVED", detail: "RBAC + Monetary Limit Gate" },
  { step: "2. Goods Receipt", status: "RECEIVED", detail: "SERIALIZABLE Stock + Dr 1400 / Cr 2100" },
  { step: "3. 3-Way Match", status: "POSTED", detail: "Duplicate AP Guard + Dr 2100 / Cr 2000" },
  { step: "4. Settlement", status: "PAID", detail: "Idempotent Payment + Audit Trail" },
];

export default function ExecutiveDashboardPage() {
  return (
    <PermissionGate allowedRoles={["erp_admin", "department_manager", "finance_officer"]}>
      <section aria-labelledby="exec-heading" className="space-y-6">
        <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
          <div>
            <h2 id="exec-heading" className="text-2xl font-bold tracking-tight text-slate-900">
              Executive ERP Dashboard
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Consolidated Finance, Procurement, Inventory, and Sales telemetry backed by PostgreSQL &amp; FastAPI Reporting.
            </p>
          </div>
          <StatusBadge status="COMPLETED" />
        </header>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {KPI_CARDS.map((kpi) => (
            <article key={kpi.label} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{kpi.label}</p>
              <p className={`text-2xl font-bold mt-1.5 font-mono ${kpi.accent}`}>{kpi.value}</p>
              <p className="text-xs text-slate-500 mt-1.5">{kpi.sub}</p>
            </article>
          ))}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-slate-900">Purchase-to-Pay (P2P) Transactional Saga Health</h3>
            <span className="text-xs text-slate-500">Auto-compensates on stage failure</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            {PIPELINE_STEPS.map((s) => (
              <div key={s.step} className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">{s.step}</span>
                  <StatusBadge status={s.status} />
                </div>
                <p className="text-xs text-slate-600">{s.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </PermissionGate>
  );
}
