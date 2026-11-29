import crypto from "crypto";
import { NextFunction, Request, Response } from "express";
import { pool } from "../db/pool";

/**
 * Idempotency-Key Middleware (Assessment 02, 03, 07, 08).
 * Guarantees safe retries for mutating ERP operations:
 * - Same key + same payload hash -> replays stored response without re-executing mutation.
 * - Same key + different payload hash -> returns 409 IDEMPOTENCY_CONFLICT.
 */
export function requireIdempotencyKey(req: Request, res: Response, next: NextFunction) {
  const key = req.headers["idempotency-key"] as string | undefined;
  if (!key || key.trim().length < 8) {
    return res.status(400).json({
      error: {
        code: "MISSING_IDEMPOTENCY_KEY",
        message: "Header 'Idempotency-Key' (min 8 chars) is required for this operation.",
        requestId: req.requestId,
      },
    });
  }

  const orgId = req.auth?.organizationId;
  if (!orgId) {
    return res.status(401).json({
      error: { code: "UNAUTHORIZED", message: "Authentication required.", requestId: req.requestId },
    });
  }

  const endpoint = `${req.method} ${req.baseUrl}${req.path}`;
  const requestHash = crypto
    .createHash("sha256")
    .update(JSON.stringify(req.body ?? {}))
    .digest("hex");

  pool
    .query(
      `SELECT request_hash, response_status, response_body
       FROM idempotency_keys
       WHERE organization_id = $1 AND idempotency_key = $2 AND endpoint = $3`,
      [orgId, key, endpoint]
    )
    .then(({ rows }) => {
      if (rows.length > 0) {
        const existing = rows[0];
        if (existing.request_hash !== requestHash) {
          return res.status(409).json({
            error: {
              code: "IDEMPOTENCY_CONFLICT",
              message: "Idempotency-Key was already used with a different request payload.",
              requestId: req.requestId,
            },
          });
        }
        if (existing.response_status) {
          res.setHeader("X-Idempotent-Replay", "true");
          return res.status(existing.response_status).json(existing.response_body);
        }
      }

      const originalJson = res.json.bind(res);
      res.json = ((body: unknown) => {
        pool
          .query(
            `INSERT INTO idempotency_keys (organization_id, idempotency_key, endpoint, request_hash, response_status, response_body)
             VALUES ($1, $2, $3, $4, $5, $6::jsonb)
             ON CONFLICT (organization_id, idempotency_key, endpoint)
             DO UPDATE SET response_status = $5, response_body = $6::jsonb`,
            [orgId, key, endpoint, requestHash, res.statusCode, JSON.stringify(body)]
          )
          .catch(() => {});
        return originalJson(body);
      }) as Response["json"];

      return next();
    })
    .catch(next);
}
