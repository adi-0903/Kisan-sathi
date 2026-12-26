import type { RequestHandler } from "express";
import type { ZodError, ZodType } from "zod";
import { createErrorResponse } from "../utils/errors";
import { sessionUidSchema } from "../validation/common";

function formatZodIssues(err: ZodError): Array<{ field: string; message: string }> {
  return err.issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.join(".") : "request",
    message: issue.message,
  }));
}

function sendValidationError(
  res: Parameters<RequestHandler>[1],
  err: ZodError
): void {
  const details = formatZodIssues(err);
  const first = details[0];
  const summary = first
    ? (first.field === "request" ? first.message : `${first.field}: ${first.message}`)
    : "Invalid request input.";
  res.status(400).json({
    ...createErrorResponse(summary, "VALIDATION_ERROR"),
    details,
  });
}

export function validateBody<T extends ZodType>(schema: T): RequestHandler {
  return (req, res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      sendValidationError(res, result.error);
      return;
    }
    req.body = result.data;
    next();
  };
}

export function validateQuery<T extends ZodType>(schema: T): RequestHandler {
  return (req, res, next) => {
    const result = schema.safeParse(req.query ?? {});
    if (!result.success) {
      sendValidationError(res, result.error);
      return;
    }
    req.query = result.data as typeof req.query;
    next();
  };
}

/**
 * Validates the `x-session-uid` header format whenever it is present.
 * Missing header handling remains in `requireAuth` (or route-level checks).
 */
export const validateSessionUidHeader: RequestHandler = (req, res, next) => {
  const raw = req.header("x-session-uid");
  if (raw === undefined || raw === "") {
    next();
    return;
  }
  const result = sessionUidSchema.safeParse(raw);
  if (!result.success) {
    sendValidationError(res, result.error);
    return;
  }
  next();
};
