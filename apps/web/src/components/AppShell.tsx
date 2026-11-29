"use client";

import React from "react";
import Link from "next/link";

export type ErpRole =
  | "procurement_officer"
  | "warehouse_operator"
  | "sales_user"
  | "finance_officer"
  | "department_manager"
  | "erp_admin";

interface NavItem {
  href: string;
  label: string;
  allowedRoles: ErpRole[];
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Executive", allowedRoles: ["erp_admin", "department_manager", "finance_officer"] },
  { href: "/finance", label: "Finance & GL", allowedRoles: ["erp_admin", "finance_officer"] },
  { href: "/procurement", label: "Procurement (P2P)", allowedRoles: ["erp_admin", "procurement_officer", "department_manager"] },
  { href: "/inventory", label: "Inventory & GRN", allowedRoles: ["erp_admin", "warehouse_operator", "procurement_officer"] },
  { href: "/sales", label: "Sales (O2C)", allowedRoles: ["erp_admin", "sales_user", "finance_officer"] },
  { href: "/vendors", label: "Vendors", allowedRoles: ["erp_admin", "procurement_officer"] },
  { href: "/approvals", label: "Approvals", allowedRoles: ["erp_admin", "department_manager", "finance_officer"] },
  { href: "/audit", label: "Audit & Incidents", allowedRoles: ["erp_admin", "finance_officer"] },
];

/**
 * Shared Permission-Aware ERP Shell (Assessment 01).
 * NOTE: UI role gating is strictly for UX ergonomics; every action is enforced server-side
 * by the Express RBAC/ABAC middleware (Assessment 04).
 */
export function AppShell({ role, children }: { role: ErpRole; children: React.ReactNode }) {
  const visibleItems = NAV_ITEMS.filter((item) => item.allowedRoles.includes(role));

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <aside aria-label="Primary ERP Navigation" className="w-64 bg-slate-900 text-slate-100 p-5 flex flex-col gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-teal-400 font-semibold">EnterpriseX</p>
          <h1 className="text-lg font-bold">Integrated ERP</h1>
        </div>
        <nav className="flex flex-col gap-1">
          {visibleItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="px-3 py-2 rounded-md text-sm font-medium hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-400"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto text-xs text-slate-400 border-t border-slate-800 pt-3">
          Active Role: <span className="text-slate-200 font-mono">{role}</span>
        </div>
      </aside>
      <main className="flex-1 p-8 max-w-6xl">{children}</main>
    </div>
  );
}
