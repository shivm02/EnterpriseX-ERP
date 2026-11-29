import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "staging", "production"]).default("development"),
  API_PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(10),
  REDIS_URL: z.string().default("redis://localhost:6379/0"),
  JWT_ACCESS_SECRET: z.string().min(16),
  JWT_REFRESH_SECRET: z.string().min(16),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  JWT_REFRESH_TTL_SECONDS: z.coerce.number().int().positive().default(604800),
  FINANCE_SERVICE_URL: z.string().url().default("http://finance-py:8000"),
  INTERNAL_SERVICE_TOKEN: z.string().min(8),
  CORS_ALLOWED_ORIGINS: z.string().default("http://localhost:3000"),
  INTEGRATION_MODE: z.enum(["mock", "live"]).default("mock"),
  VENDOR_WEBHOOK_SECRET: z.string().min(8).default("dev-vendor-webhook-secret"),
});

export const env = EnvSchema.parse(process.env);
