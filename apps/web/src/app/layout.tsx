import React from "react";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { AppShell } from "@/components/AppShell";

export const metadata = {
  title: "EnterpriseX ERP — Integrated Finance, Procurement, Inventory & Sales",
  description: "Modular Enterprise Resource Planning platform with double-entry ledger integrity and P2P/O2C Sagas.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
