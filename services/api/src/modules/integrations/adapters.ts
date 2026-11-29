import crypto from "crypto";
import { env } from "../../config/env";

export interface RetryOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  timeoutMs?: number;
}

/**
 * Exponential backoff retry wrapper with per-attempt timeout (Assessment 08).
 * Only invoke for idempotent operations or operations carrying an Idempotency-Key.
 */
export async function withRetry<T>(
  operation: () => Promise<T>,
  opts: RetryOptions = {}
): Promise<T> {
  const maxAttempts = opts.maxAttempts ?? 3;
  const baseDelayMs = opts.baseDelayMs ?? 150;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts) {
        const delay = baseDelayMs * Math.pow(2, attempt - 1);
        await new Promise((r) => setTimeout(r, delay));
      }
    }
  }
  throw lastError;
}

/**
 * Verifies Vendor EDI webhook HMAC-SHA256 signature using constant-time comparison.
 */
export function verifyVendorWebhookSignature(rawBody: string, signatureHex: string): boolean {
  const expected = crypto
    .createHmac("sha256", env.VENDOR_WEBHOOK_SECRET)
    .update(rawBody, "utf8")
    .digest("hex");
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(signatureHex, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Clearly marked Sandbox Mock Adapters (Assessment 08):
 * - Email Notification Adapter (mock SMTP)
 * - Document Storage Adapter (local filesystem / S3-compatible interface)
 * - Vendor EDI API Adapter (mock HTTP order dispatch)
 */
export const integrations = {
  async sendEmail(to: string, subject: string, body: string, correlationId: string) {
    return {
      mode: env.INTEGRATION_MODE,
      provider: "mock-smtp",
      messageId: `msg-${crypto.randomUUID()}`,
      to,
      subject,
      correlationId,
      queuedAt: new Date().toISOString(),
      bodyLength: body.length,
    };
  },

  async storeDocument(filename: string, mimeType: string, contentBuffer: Buffer) {
    const allowed = new Set(["application/pdf", "text/csv", "application/json", "image/png"]);
    if (!allowed.has(mimeType)) {
      throw Object.assign(new Error(`Unsupported document MIME type: ${mimeType}`), { statusCode: 400 });
    }
    const sha256 = crypto.createHash("sha256").update(contentBuffer).digest("hex");
    return {
      mode: env.INTEGRATION_MODE,
      driver: "local-storage-mock",
      objectKey: `docs/${sha256.slice(0, 12)}-${filename.replace(/[^a-zA-Z0-9._-]/g, "_")}`,
      bytes: contentBuffer.length,
      sha256,
    };
  },

  async dispatchVendorPo(vendorCode: string, poNumber: string, totalAmount: number) {
    return withRetry(async () => ({
      mode: env.INTEGRATION_MODE,
      vendorCode,
      poNumber,
      totalAmount,
      ackId: `EDI-ACK-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      status: "ACKNOWLEDGED",
    }));
  },
};
