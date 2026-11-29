import { NextFunction, Request, Response } from "express";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { env } from "../config/env";

export type ErpRole =
  | "procurement_officer"
  | "warehouse_operator"
  | "sales_user"
  | "finance_officer"
  | "department_manager"
  | "erp_admin";

export interface UserScope {
  organizationId: string;
  branchId?: string | null;
  departmentId?: string | null;
  warehouseId?: string | null;
  moduleName: string;
  canRead: boolean;
  canWrite: boolean;
  canApprove: boolean;
}

export interface AuthContext {
  userId: string;
  organizationId: string;
  role: ErpRole;
  jti: string;
  scopes: UserScope[];
  approvalLimits: Record<string, number>;
}

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      auth?: AuthContext;
    }
  }
}

// In-memory revocation set mirrors Redis blacklist for fast checks/tests
export const revokedTokenIds = new Set<string>();

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction) {
  const id = (req.headers["x-request-id"] as string) || crypto.randomUUID();
  req.requestId = id;
  res.setHeader("X-Request-Id", id);
  next();
}

export function authenticate(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({
      error: { code: "UNAUTHORIZED", message: "Missing bearer token.", requestId: req.requestId },
    });
  }
  const token = header.slice(7);
  try {
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as AuthContext;
    if (revokedTokenIds.has(payload.jti)) {
      return res.status(401).json({
        error: { code: "TOKEN_REVOKED", message: "Session token has been revoked.", requestId: req.requestId },
      });
    }
    req.auth = payload;
    return next();
  } catch {
    return res.status(401).json({
      error: { code: "INVALID_TOKEN", message: "Invalid or expired access token.", requestId: req.requestId },
    });
  }
}

export interface AuthorizationRequirement {
  moduleName: string;
  action: "read" | "write" | "approve";
  documentType?: "PURCHASE_ORDER" | "VENDOR_INVOICE" | "JOURNAL_ENTRY" | "SALES_ORDER";
  getResourceScope?: (req: Request) => {
    organizationId?: string;
    branchId?: string;
    departmentId?: string;
    warehouseId?: string;
    amount?: number;
  };
}

/**
 * Server-side RBAC + ABAC Authorization Middleware (Assessment 04).
 * Enforces organization, branch, department, warehouse, module access, and monetary approval limits.
 */
export function authorize(reqSpec: AuthorizationRequirement) {
  return (req: Request, res: Response, next: NextFunction) => {
    const auth = req.auth;
    if (!auth) {
      return res.status(401).json({
        error: { code: "UNAUTHORIZED", message: "Authentication required.", requestId: req.requestId },
      });
    }

    const resource = reqSpec.getResourceScope ? reqSpec.getResourceScope(req) : {};
    if (resource.organizationId && resource.organizationId !== auth.organizationId) {
      return res.status(403).json({
        error: { code: "CROSS_TENANT_DENIED", message: "Cross-organization access is prohibited.", requestId: req.requestId },
      });
    }

    if (auth.role === "erp_admin") {
      return next();
    }

    const matchingScope = auth.scopes.find((s) => {
      const modMatch = s.moduleName === "*" || s.moduleName === reqSpec.moduleName;
      const permMatch =
        (reqSpec.action === "read" && s.canRead) ||
        (reqSpec.action === "write" && s.canWrite) ||
        (reqSpec.action === "approve" && s.canApprove);
      const branchMatch = !resource.branchId || !s.branchId || s.branchId === resource.branchId;
      const deptMatch = !resource.departmentId || !s.departmentId || s.departmentId === resource.departmentId;
      const whMatch = !resource.warehouseId || !s.warehouseId || s.warehouseId === resource.warehouseId;
      return modMatch && permMatch && branchMatch && deptMatch && whMatch;
    });

    if (!matchingScope) {
      return res.status(403).json({
        error: {
          code: "FORBIDDEN",
          message: `Insufficient scope for ${reqSpec.action} on module '${reqSpec.moduleName}'.`,
          requestId: req.requestId,
        },
      });
    }

    if (reqSpec.action === "approve" && reqSpec.documentType && typeof resource.amount === "number") {
      const limit = auth.approvalLimits[reqSpec.documentType] ?? 0;
      if (resource.amount > limit) {
        return res.status(403).json({
          error: {
            code: "APPROVAL_LIMIT_EXCEEDED",
            message: `Amount ${resource.amount.toFixed(2)} exceeds your approval limit (${limit.toFixed(2)}) for ${reqSpec.documentType}.`,
            requestId: req.requestId,
          },
        });
      }
    }

    return next();
  };
}

export function safeErrorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  const status = (err as { statusCode?: number })?.statusCode || 500;
  const code = (err as { code?: string })?.code || "INTERNAL_SERVER_ERROR";
  const message = status >= 500 ? "An unexpected internal error occurred." : (err as Error).message;
  res.status(status).json({
    error: { code, message, requestId: req.requestId },
  });
}
