"use client";

import React from "react";
import { ErpRole, useErpRole } from "./Providers";

interface PermissionGateProps {
  allowedRoles: ErpRole[];
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

/**
 * UI-level permission guard (Assessment 01).
 * UX convenience only — authoritative enforcement occurs server-side in Express middleware (Assessment 04).
 */
export function PermissionGate({ allowedRoles, children, fallback }: PermissionGateProps) {
  const { role } = useErpRole();
  if (!allowedRoles.includes(role)) {
    return (
      fallback ?? (
        <div
          role="alert"
          className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-amber-900"
        >
          <h3 className="font-semibold text-base">Access Restricted for Role: {role}</h3>
          <p className="text-sm mt-1 text-amber-800">
            Your active persona does not hold module permission for this view. Switch roles in the top bar or contact an ERP Administrator.
          </p>
        </div>
      )
    );
  }
  return <>{children}</>;
}
