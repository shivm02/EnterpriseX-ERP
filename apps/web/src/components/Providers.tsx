"use client";

import React, { createContext, useContext, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

export type ErpRole =
  | "erp_admin"
  | "finance_officer"
  | "procurement_officer"
  | "warehouse_operator"
  | "sales_user"
  | "department_manager";

interface RoleContextValue {
  role: ErpRole;
  setRole: (role: ErpRole) => void;
  approvalLimit: number;
}

const ROLE_LIMITS: Record<ErpRole, number> = {
  erp_admin: 1_000_000,
  finance_officer: 100_000,
  department_manager: 25_000,
  procurement_officer: 5_000,
  warehouse_operator: 0,
  sales_user: 0,
};

const RoleContext = createContext<RoleContextValue>({
  role: "erp_admin",
  setRole: () => {},
  approvalLimit: 1_000_000,
});

export function useErpRole() {
  return useContext(RoleContext);
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } })
  );
  const [role, setRole] = useState<ErpRole>("erp_admin");

  return (
    <QueryClientProvider client={queryClient}>
      <RoleContext.Provider value={{ role, setRole, approvalLimit: ROLE_LIMITS[role] }}>
        {children}
      </RoleContext.Provider>
    </QueryClientProvider>
  );
}
