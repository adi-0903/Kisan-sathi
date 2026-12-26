import type { Response } from "express";
import { ErrorResponse } from "../types";
import { generateErrorId, logServerError } from "./logger";

export const createErrorResponse = (
  message: string,
  code: string = "INTERNAL_SERVER_ERROR",
  referenceId?: string
): ErrorResponse => ({
  error: message,
  code,
  ...(referenceId ? { referenceId } : {}),
  timestamp: new Date().toISOString(),
});

/**
 * Logs full redacted error details on the server and returns only a friendly
 * message with a short opaque reference ID to the client.
 */
export const sendSafeServerError = (
  res: Response,
  context: string,
  err: unknown,
  userMessage = "Something went wrong on our end. Please try again.",
  status = 500,
  code = status === 502 ? "BAD_GATEWAY" : status === 503 ? "SERVICE_UNAVAILABLE" : "INTERNAL_SERVER_ERROR"
): Response => {
  const referenceId = generateErrorId();
  logServerError(referenceId, context, err);
  return res.status(status).json(createErrorResponse(userMessage, code, referenceId));
};
