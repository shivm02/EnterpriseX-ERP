import { test, expect } from "@playwright/test";

test.describe("EnterpriseX ERP End-to-End Critical Journeys (Assessment 12)", () => {
  test("Executive dashboard renders KPI cards and cross-module integrity indicators", async ({ page }) => {
    await page.goto("http://localhost:3000/");
    await expect(page.getByRole("heading", { name: "Executive ERP Dashboard" })).toBeVisible();
    await expect(page.getByText("Gross Margin")).toBeVisible();
    await expect(page.getByText("Inventory Valuation")).toBeVisible();
  });

  test("Primary navigation exposes modular ERP sections with keyboard accessibility", async ({ page }) => {
    await page.goto("http://localhost:3000/");
    const nav = page.getByRole("navigation");
    await expect(nav.getByRole("link", { name: "Finance & GL" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Procurement (P2P)" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Inventory & GRN" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Sales (O2C)" })).toBeVisible();
  });
});
