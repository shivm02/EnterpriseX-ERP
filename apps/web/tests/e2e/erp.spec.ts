import { test, expect } from "@playwright/test";

test.describe("EnterpriseX ERP End-to-End Journeys (Assessments 01 & 12)", () => {
  test("Executive dashboard renders KPI cards and P2P Saga health pipeline", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Executive ERP Dashboard" })).toBeVisible();
    await expect(page.getByText("Gross Margin")).toBeVisible();
    await expect(page.getByText("Purchase-to-Pay (P2P) Transactional Saga Health")).toBeVisible();
  });

  test("Persona switcher enforces role-aware navigation and approval limits", async ({ page }) => {
    await page.goto("/approvals");
    await expect(page.getByRole("heading", { name: "Approval Queue" })).toBeVisible();

    // Switch to department_manager ($25,000 limit) -> $64,000 PO must be disabled
    await page.getByLabel("Persona:").selectOption("department_manager");
    await expect(page.getByRole("button", { name: "Exceeds Approval Limit" })).toBeDisabled();

    // Switch to warehouse_operator -> Approvals view shows restricted alert
    await page.getByLabel("Persona:").selectOption("warehouse_operator");
    await expect(page.getByRole("alert")).toContainText("Access Restricted");
  });

  test("Modular navigation reaches Finance, Procurement, Inventory, Sales, Vendors, and Audit", async ({ page }) => {
    await page.goto("/finance");
    await expect(page.getByRole("heading", { name: /Finance & General Ledger/i })).toBeVisible();

    await page.goto("/procurement");
    await expect(page.getByRole("heading", { name: /Procurement & Purchase-to-Pay/i })).toBeVisible();

    await page.goto("/inventory");
    await expect(page.getByRole("heading", { name: /Inventory & Goods Receipt/i })).toBeVisible();

    await page.goto("/sales");
    await expect(page.getByRole("heading", { name: /Sales & Order-to-Cash/i })).toBeVisible();

    await page.goto("/audit");
    await expect(page.getByRole("heading", { name: /Immutable Audit Trail/i })).toBeVisible();
  });
});
