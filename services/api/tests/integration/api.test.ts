import { describe, it, expect } from "vitest";
import request from "supertest";
import crypto from "crypto";
import { createApp } from "../../src/app";

describe("EnterpriseX Core Express API Integration Tests (Assessments 02, 04, 08)", () => {
  const app = createApp();

  it("returns 200 on /health/live with X-Request-Id header", async () => {
    const res = await request(app).get("/health/live");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(res.headers["x-request-id"]).toBeTruthy();
  });

  it("rejects unauthenticated access to /api/v1/finance/accounts with 401", async () => {
    const res = await request(app).get("/api/v1/finance/accounts");
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
  });

  it("rejects tampered Vendor EDI webhook HMAC signature with 401 and accepts valid signature", async () => {
    const payload = { poNumber: "PO-2026-0042", status: "ACKNOWLEDGED" };
    const badRes = await request(app)
      .post("/api/v1/integrations/vendor-webhook")
      .set("X-Vendor-Signature", "deadbeef")
      .send(payload);
    expect(badRes.status).toBe(401);

    const secret = process.env.VENDOR_WEBHOOK_SECRET || "dev-vendor-webhook-secret";
    const sig = crypto.createHmac("sha256", secret).update(JSON.stringify(payload)).digest("hex");
    const okRes = await request(app)
      .post("/api/v1/integrations/vendor-webhook")
      .set("X-Vendor-Signature", sig)
      .send(payload);
    expect(okRes.status).toBe(202);
  });
});
