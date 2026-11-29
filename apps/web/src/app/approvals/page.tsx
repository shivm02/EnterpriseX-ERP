"use client";

import React, { useState } from "react";
import { PermissionGate } from "@/components/PermissionGate";
import { useErpRole } from "@/components/Providers";
import { StatusBadge } from "@/components/StatusBadge";

interface ApprovalItem {
  id: string;
  docType: string;
  docNumber: string;
  amount: number;
  department: string;
  status: string;
}

const INITIAL_QUEUE: ApprovalItem[] = [
  { id: "ap-1", docType: "PURCHASE_ORDER", docNumber: "PO-2026-0042", amount: 18200, department: "PROC", status: "PENDING" },
  { id: "ap-2", docType: "PURCHASE_ORDER", docNumber: "PO-2026-0049", amount: 64000, department: "PROC", status: "PENDING" },
];

export default function ApprovalsPage() {
  const { approvalLimit } = useErpRole();
  const [items, setItems] = useState(INITIAL_QUEUE);

  const decide = (id: string, status: "APPROVED" | "REJECTED") => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, status } : it)));
  };

  return (
    <PermissionGate allowedRoles={["erp_admin", "department_manager", "finance_officer"]}>
      <section className="space-y-6">
        <header>
          <h2 className="text-2xl font-bold tracking-tight">Approval Queue</h2>
          <p className="text-sm text-slate-600">
            Active persona monetary limit: <span className="font-mono font-semibold text-teal-700">${approvalLimit.toLocaleString()}</span> (server-enforced via Express RBAC/ABAC).
          </p>
        </header>

        <div className="space-y-3">
          {items.map((item) => {
            const exceedsLimit = item.amount > approvalLimit;
            return (
              <article key={item.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">{item.docNumber}</span>
                    <span className="text-xs text-slate-500">({item.docType} · Dept {item.department})</span>
                    <StatusBadge status={item.status} />
                  </div>
                  <p className="text-sm font-mono text-slate-700 mt-1">${item.amount.toLocaleString()}.00</p>
                </div>

                {item.status === "PENDING" && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={exceedsLimit}
                      onClick={() => decide(item.id, "APPROVED")}
                      className="rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed"
                    >
                      {exceedsLimit ? "Exceeds Approval Limit" : "Approve"}
                    </button>
                    <button
                      type="button"
                      onClick={() => decide(item.id, "REJECTED")}
                      className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </PermissionGate>
  );
}
