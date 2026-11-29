import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Providers } from "@/components/Providers";
import { PermissionGate } from "@/components/PermissionGate";

describe("PermissionGate (Assessment 01)", () => {
  it("renders protected module content when active persona is allowed", () => {
    render(
      <Providers>
        <PermissionGate allowedRoles={["erp_admin"]}>
          <div>Finance Ledger View</div>
        </PermissionGate>
      </Providers>
    );
    expect(screen.getByText("Finance Ledger View")).toBeDefined();
  });

  it("renders accessible restricted alert when active persona lacks permission", () => {
    render(
      <Providers>
        <PermissionGate allowedRoles={["warehouse_operator"]}>
          <div>Hidden Content</div>
        </PermissionGate>
      </Providers>
    );
    expect(screen.getByRole("alert")).toBeDefined();
    expect(screen.queryByText("Hidden Content")).toBeNull();
  });
});
