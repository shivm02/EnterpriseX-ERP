import React from "react";
import { AppShell } from "@/components/AppShell";

export const metadata = {
  title: "EnterpriseX ERP",
  description: "Integrated Finance, Procurement, Inventory & Sales ERP",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppShell role="erp_admin">{children}</AppShell>
      </body>
    </html>
  );
}
