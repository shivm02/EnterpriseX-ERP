import React from "react";

const STYLES: Record<string, string> = {
  OPEN: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  ACTIVE: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  POSTED: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  PAID: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  COMPLETED: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  APPROVED: "bg-teal-50 text-teal-700 ring-teal-600/20",
  RECEIVED: "bg-sky-50 text-sky-700 ring-sky-600/20",
  INVOICED: "bg-indigo-50 text-indigo-700 ring-indigo-600/20",
  PENDING: "bg-amber-50 text-amber-700 ring-amber-600/20",
  PENDING_APPROVAL: "bg-amber-50 text-amber-700 ring-amber-600/20",
  COMPENSATED: "bg-orange-50 text-orange-700 ring-orange-600/20",
  CLOSED: "bg-slate-100 text-slate-600 ring-slate-500/20",
  VOIDED: "bg-rose-50 text-rose-700 ring-rose-600/20",
  CANCELLED: "bg-rose-50 text-rose-700 ring-rose-600/20",
};

export function StatusBadge({ status }: { status: string }) {
  const cls = STYLES[status] ?? "bg-slate-100 text-slate-700 ring-slate-500/20";
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${cls}`}>
      {status.replace(/_/g, " ")}
    </span>
  );
}
