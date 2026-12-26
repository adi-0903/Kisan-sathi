import { Request, Response, NextFunction } from "express";
import { verifySessionFromRequest, type SessionPayload } from "../utils/session";
import { createErrorResponse } from "../utils/errors";

export interface AuthenticatedRequest extends Request {
  auth?: SessionPayload;
}

/**
 * Verifies the HMAC-signed HttpOnly session cookie (or Authorization Bearer token)
 * and attaches `req.auth`. Never trusts the unsigned `x-session-uid` header.
 */
export function attachSession(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const session = verifySessionFromRequest(req);
  if (session) {
    req.auth = session;
  }
  next();
}

/**
 * Strictly requires a verified signed session. Used for AI routes, checkout, and account endpoints.
 */
export function requireVerifiedSession(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.auth) {
    res.status(401).json(createErrorResponse("Please sign in to continue.", "UNAUTHORIZED"));
    return;
  }
  next();
}

/**
 * Middleware for `/api/db/*` routes:
 * - Allows unauthenticated read-only access ONLY to the public `products` catalog.
 * - Requires a valid signed session for every other collection and all writes.
 * - Blocks accessing another user's `users` document ID.
 */
export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const collection = req.query.collection || req.body?.collection;
  const docId = req.query.docId || req.body?.docId;

  if (!req.auth) {
    const isPublicProductRead =
      collection === "products" &&
      (req.method === "GET" ||
        (req.method === "POST" && (req.path === "/query/list" || req.path === "/query/get")));
    if (isPublicProductRead) {
      next();
      return;
    }
    res.status(401).json(createErrorResponse("Please sign in to continue.", "UNAUTHORIZED"));
    return;
  }

  if (collection === "users" && docId && docId !== req.auth.uid) {
    res.status(403).json(createErrorResponse("You do not have permission to access this account.", "FORBIDDEN"));
    return;
  }

  next();
}
