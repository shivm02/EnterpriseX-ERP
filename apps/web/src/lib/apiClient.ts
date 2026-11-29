import { z } from "zod";

export const PurchaseOrderSchema = z.object({
  poNumber: z.string().min(4).max(40),
  vendorId: z.string().uuid(),
  warehouseId: z.string().uuid(),
  departmentId: z.string().uuid(),
  itemId: z.string().uuid(),
  quantity: z.coerce.number().positive(),
  unitCost: z.coerce.number().nonnegative(),
});

export type PurchaseOrderInput = z.infer<typeof PurchaseOrderSchema>;

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { idempotencyKey?: string; accessToken?: string } = {}
): Promise<T> {
  const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000/api/v1";
  const headers = new Headers(options.headers);
  headers.set("Content-Type", "application/json");
  headers.set("X-Request-Id", crypto.randomUUID());
  if (options.idempotencyKey) headers.set("Idempotency-Key", options.idempotencyKey);
  if (options.accessToken) headers.set("Authorization", `Bearer ${options.accessToken}`);

  const res = await fetch(`${baseUrl}${path}`, { ...options, headers });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body?.error?.message || `API request failed with HTTP ${res.status}`);
  }
  return body as T;
}
