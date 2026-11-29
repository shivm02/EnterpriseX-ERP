import { Router } from "express";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../../config/env";
import { pool } from "../../db/pool";
import { authenticate, AuthContext, revokedTokenIds } from "../../middleware/security";

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

export const authRouter = Router();

authRouter.post("/login", async (req, res, next) => {
  try {
    const parsed = LoginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Valid email and password required.", requestId: req.requestId } });
    }
    const { rows } = await pool.query(
      `SELECT id, organization_id, email, full_name, password_hash, role, is_active FROM users WHERE email = $1`,
      [parsed.data.email]
    );
    if (!rows.length || !rows[0].is_active) {
      return res.status(401).json({ error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password.", requestId: req.requestId } });
    }
    const user = rows[0];
    const ok = await bcrypt.compare(parsed.data.password, user.password_hash);
    if (!ok) {
      return res.status(401).json({ error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password.", requestId: req.requestId } });
    }

    const scopesRes = await pool.query(
      `SELECT organization_id AS "organizationId", branch_id AS "branchId", department_id AS "departmentId",
              warehouse_id AS "warehouseId", module_name AS "moduleName", can_read AS "canRead", can_write AS "canWrite", can_approve AS "canApprove"
       FROM user_scopes WHERE user_id = $1`,
      [user.id]
    );
    const limitsRes = await pool.query(
      `SELECT document_type, max_amount FROM approval_limits WHERE user_id = $1`,
      [user.id]
    );
    const approvalLimits: Record<string, number> = {};
    for (const r of limitsRes.rows) approvalLimits[r.document_type] = Number(r.max_amount);

    const ctx: AuthContext = {
      userId: user.id,
      organizationId: user.organization_id,
      role: user.role,
      jti: crypto.randomUUID(),
      scopes: scopesRes.rows,
      approvalLimits,
    };

    const accessToken = jwt.sign(ctx, env.JWT_ACCESS_SECRET, { expiresIn: env.JWT_ACCESS_TTL_SECONDS });
    const refreshToken = jwt.sign({ userId: user.id, jti: ctx.jti }, env.JWT_REFRESH_SECRET, { expiresIn: env.JWT_REFRESH_TTL_SECONDS });

    return res.json({
      data: {
        accessToken,
        refreshToken,
        expiresIn: env.JWT_ACCESS_TTL_SECONDS,
        user: { id: user.id, email: user.email, fullName: user.full_name, role: user.role },
      },
    });
  } catch (err) {
    return next(err);
  }
});

authRouter.post("/revoke", authenticate, (req, res) => {
  if (req.auth?.jti) revokedTokenIds.add(req.auth.jti);
  res.json({ data: { revoked: true, requestId: req.requestId } });
});

authRouter.get("/me", authenticate, (req, res) => {
  res.json({ data: req.auth });
});
