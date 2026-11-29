"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ErpRole, useErpRole } from "./Providers";

interface NavItem {
  href: string;
  label: string;
  badge?: string;
  allowedRoles: ErpRole[];
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Executive Overview", allowedRoles: ["erp_admin", "department_manager", "finance_officer"] },
  { href: "/finance", label: "Finance & GL", allowedRoles: ["erp_admin", "finance_officer"] },
  { href: "/procurement", label: "Procurement (P2P)", allowedRoles: ["erp_admin", "procurement_officer", "department_manager"] },
  { href: "/inventory", label: "Inventory & GRN", allowedRoles: ["erp_admin", "warehouse_operator", "procurement_officer"] },
  { href: "/sales", label: "Sales & AR (O2C)", allowedRoles: ["erp_admin", "sales_user", "finance_officer"] },
  { href: "/vendors", label: "Vendors & EDI", allowedRoles: ["erp_admin", "procurement_officer"] },
  { href: "/approvals", label: "Approval Queue", badge: "2", allowedRoles: ["erp_admin", "department_manager", "finance_officer"] },
  { href: "/audit", label: "Audit & Incidents", allowedRoles: ["erp_admin", "finance_officer"] },
];

const ALL_ROLES: ErpRole[] = [
  "erp_admin",
  "finance_officer",
  "procurement_officer",
  "warehouse_operator",
  "sales_user",
  "department_manager",
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { role, setRole, approvalLimit } = useErpRole();
  const visibleItems = NAV_ITEMS.filter((item) => item.allowedRoles.includes(role));

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <aside
        aria-label="Primary ERP Navigation"
        className="w-64 shrink-0 bg-slate-950 text-slate-100 flex flex-col border-r border-slate-800"
      >
        <div className="px-6 py-5 border-b border-slate-800/80">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-teal-400" aria-hidden="true" />
            <span className="text-xs font-semibold uppercase tracking-widest text-teal-400">EnterpriseX</span>
          </div>
          <h1 className="text-base font-bold tracking-tight mt-1 text-white">Integrated ERP</h1>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {visibleItems.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-teal-400 ${
                  active
                    ? "bg-teal-500/15 text-teal-300 ring-1 ring-teal-500/30"
                    : "text-slate-300 hover:bg-slate-900 hover:text-white"
                }`}
              >
                <span>{item.label}</span>
                {item.badge && (
                  <span className="rounded-full bg-amber-500/20 text-amber-300 px-2 py-0.5 text-xs font-semibold">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 text-xs space-y-1 text-slate-400">
          <p className="font-medium text-slate-200">Org: EX-CORP (HQ-US)</p>
          <p>Approval Limit: <span className="font-mono text-teal-300">${approvalLimit.toLocaleString()}</span></p>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-8 flex items-center justify-between gap-4">
          <div className="text-xs text-slate-500">
            Fiscal Period <span className="font-semibold text-slate-800">2026-11 (OPEN)</span> · Double-Entry Enforced
          </div>
          <div className="flex items-center gap-3">
            <label htmlFor="role-switcher" className="text-xs font-medium text-slate-600">
              Persona:
            </label>
            <select
              id="role-switcher"
              value={role}
              onChange={(e) => setRole(e.target.value as ErpRole)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
            >
              {ALL_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
        </header>

        <main className="flex-1 p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
