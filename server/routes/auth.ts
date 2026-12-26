import { Router } from "express";
import { eq } from "drizzle-orm";
import { db } from "../../src/db/index.js";
import { appData } from "../../src/db/schema.js";
import { hashPin, verifyPin } from "../utils/hash";
import {
  acquireUserIdentityLock,
  findUserByEmail,
  findUserByPhone,
  findUserConflict,
  formatCanonicalPhone,
  getCanonicalUserDocId,
  isValidEmailFormat,
  mapUserUniqueViolation,
  normalizeEmailKey,
  normalizePhoneKey,
  stripSensitiveUserFields,
} from "../utils/users";
import {
  availabilityLimiters,
  dbReadLimiters,
  loginLimiters,
  otpVerifyLimiters,
  publicConfigLimiters,
  registerLimiters,
} from "../middleware/rateLimiter";
import { clearSessionCookie, issueSessionCookie } from "../utils/session";
import { verifyStoredOtpCode } from "../utils/otpStore";
import { requireVerifiedSession, type AuthenticatedRequest } from "../middleware/auth";
import { createErrorResponse, sendSafeServerError } from "../utils/errors";
import { validateBody, validateQuery } from "../middleware/validate";
import {
  checkAvailabilityBodySchema,
  emptyQuerySchema,
  otpLoginBodySchema,
  registerBodySchema,
  verifyPinBodySchema,
} from "../validation/schemas";

const router = Router();

// Pre-check whether a phone number or email is already registered (called before sending OTP)
router.post("/check-availability", ...availabilityLimiters, validateBody(checkAvailabilityBodySchema), (req, res) => {
  void (async () => {
    try {
      const { phone, email } = req.body ?? {};
      const phoneKey = normalizePhoneKey(phone);
      const emailKey = normalizeEmailKey(email);

      if (!phoneKey && !emailKey) {
        return res.status(400).json({ error: "Phone number or email is required." });
      }

      const conflict = await findUserConflict(db, {
        phone: phoneKey || undefined,
        email: emailKey || undefined,
      });

      if (conflict.phoneConflict || conflict.emailConflict) {
        return res.json({
          available: false,
          phoneTaken: conflict.phoneConflict,
          emailTaken: conflict.emailConflict,
          field: conflict.field,
          error: conflict.error,
        });
      }

      return res.json({
        available: true,
        phoneTaken: false,
        emailTaken: false,
      });
    } catch (err: unknown) {
      sendSafeServerError(res, "auth.checkAvailability", err, "Could not check account availability. Please try again.");
    }
  })();
});

// Atomic user registration enforcing unique normalized phone AND email
router.post("/register", ...registerLimiters, validateBody(registerBodySchema), (req, res) => {
  void (async () => {
    try {
      const {
        name,
        phone,
        email,
        pin,
        role,
        village,
        state,
        district,
        city,
        pincode,
        landSize,
      } = req.body ?? {};

      const trimmedName = String(name || "").trim().slice(0, 120);
      const phoneKey = normalizePhoneKey(phone);
      const canonicalPhone = formatCanonicalPhone(phone);
      const normalizedEmail = normalizeEmailKey(email);
      const pinStr = String(pin || "").replace(/\D/g, "");

      if (!trimmedName) {
        return res.status(400).json({ error: "Full name is required." });
      }
      if (!phoneKey || phoneKey.length < 10 || phoneKey.length > 15) {
        return res.status(400).json({ error: "A valid 10-digit mobile number is required." });
      }
      if (email && normalizedEmail && !isValidEmailFormat(normalizedEmail)) {
        return res.status(400).json({ error: "Please enter a valid email address." });
      }
      if (pinStr.length !== 4) {
        return res.status(400).json({ error: "Please set a 4-digit Security PIN." });
      }

      const docId = getCanonicalUserDocId(phone);
      const userRole = role === "consumer" ? "consumer" : "supplier";
      const hashedPin = await hashPin(pinStr);
      const now = new Date().toISOString();

      const result = await db.transaction(async (tx) => {
        await acquireUserIdentityLock(tx);

        const conflict = await findUserConflict(tx, {
          phone: canonicalPhone,
          email: normalizedEmail || undefined,
        });

        if (conflict.phoneConflict || conflict.emailConflict) {
          return { conflict };
        }

        const newUser: Record<string, unknown> = {
          uid: docId,
          id: docId,
          name: trimmedName,
          email: normalizedEmail || null,
          role: userRole,
          phone: canonicalPhone,
          village: String(village || "").trim().slice(0, 120),
          state: String(state || "").trim().slice(0, 80),
          district: String(district || "").trim().slice(0, 80),
          city: String(city || "").trim().slice(0, 80),
          pincode: String(pincode || "").replace(/\D/g, "").slice(0, 6),
          landSize: landSize !== undefined && landSize !== null ? String(landSize).slice(0, 20) : "",
          pin: hashedPin,
          createdAt: now,
          updatedAt: now,
        };

        await tx.insert(appData).values({
          id: `users:${docId}`,
          collection: "users",
          docId,
          data: JSON.stringify(newUser),
          createdAt: now,
          updatedAt: now,
        });

        return { user: newUser };
      });

      if ("conflict" in result && result.conflict) {
        return res.status(409).json({
          error: result.conflict.error,
          field: result.conflict.field,
          phoneTaken: result.conflict.phoneConflict,
          emailTaken: result.conflict.emailConflict,
        });
      }

      if (!("user" in result) || !result.user) {
        return res.status(500).json({ error: "Failed to create account." });
      }

      issueSessionCookie(res, docId, userRole);
      return res.status(201).json({
        success: true,
        user: stripSensitiveUserFields(result.user),
      });
    } catch (err: unknown) {
      const e = err as { code?: string; cause?: { code?: string } } | null;
      if (e?.code === "23505" || e?.cause?.code === "23505") {
        const mapped = mapUserUniqueViolation(err);
        return res.status(409).json({
          error: mapped.error,
          field: mapped.field,
          phoneTaken: mapped.field === "phone",
          emailTaken: mapped.field === "email",
        });
      }
      sendSafeServerError(res, "auth.register", err, "Could not create your account right now. Please try again.");
    }
  })();
});

router.post("/verify-pin", ...loginLimiters, validateBody(verifyPinBodySchema), (req, res) => {
  void (async () => {
    try {
      const { phone, pin } = req.body ?? {};
      if (!phone || !pin) {
        return res.status(400).json({ error: "Phone number and PIN are required" });
      }

      const found = await findUserByPhone(db, String(phone));
      if (!found) {
        return res.status(404).json({ error: "User not found" });
      }

      const isValid = await verifyPin(String(pin), String(found.data.pin ?? ""));
      if (isValid) {
        const safeUser = stripSensitiveUserFields({
          ...found.data,
          id: found.docId,
          uid: found.docId,
        });
        issueSessionCookie(res, found.docId, String(found.data.role || "supplier"));
        res.json({ success: true, user: safeUser });
      } else {
        res.status(401).json({ error: "Invalid PIN" });
      }
    } catch (err: unknown) {
      sendSafeServerError(res, "auth.verifyPin", err, "Could not verify your PIN right now. Please try again.");
    }
  })();
});

// Server-side Email OTP login: verifies OTP & issues signed HttpOnly session cookie
router.post("/otp-login", ...otpVerifyLimiters, validateBody(otpLoginBodySchema), (req, res) => {
  void (async () => {
    try {
      const { email, code } = req.body as { email: string; code: string };
      const cleanedEmail = normalizeEmailKey(email);
      const otpResult = verifyStoredOtpCode(`email:${cleanedEmail}`, code);
      if (otpResult.ok === false) {
        return res.status(otpResult.status).json(createErrorResponse(otpResult.error, otpResult.status === 429 ? "TOO_MANY_REQUESTS" : "INVALID_OTP"));
      }

      const found = await findUserByEmail(db, cleanedEmail);
      if (!found) {
        return res.status(404).json(createErrorResponse("No account found for this email address. Please create an account first.", "NOT_FOUND"));
      }

      const safeUser = stripSensitiveUserFields({
        ...found.data,
        id: found.docId,
        uid: found.docId,
      });
      issueSessionCookie(res, found.docId, String(found.data.role || "supplier"));
      return res.json({ success: true, user: safeUser });
    } catch (err: unknown) {
      return sendSafeServerError(res, "auth.otpLogin", err, "Could not sign in right now. Please try again.");
    }
  })();
});

router.post("/logout", ...publicConfigLimiters, validateQuery(emptyQuerySchema), (_req, res) => {
  clearSessionCookie(res);
  res.json({ success: true });
});

router.get("/me", requireVerifiedSession, ...dbReadLimiters, validateQuery(emptyQuerySchema), (req: AuthenticatedRequest, res) => {
  void (async () => {
    try {
      const uid = req.auth?.uid;
      if (!uid) {
        return res.status(401).json(createErrorResponse("Please sign in to continue.", "UNAUTHORIZED"));
      }
      const [row] = await db.select().from(appData).where(eq(appData.id, `users:${uid}`));
      if (!row) {
        clearSessionCookie(res);
        return res.status(401).json(createErrorResponse("Session expired. Please sign in again.", "UNAUTHORIZED"));
      }
      const parsed = JSON.parse(row.data) as Record<string, unknown>;
      return res.json({
        success: true,
        user: stripSensitiveUserFields({ ...parsed, id: row.docId, uid: row.docId }),
      });
    } catch (err: unknown) {
      return sendSafeServerError(res, "auth.me", err, "Could not verify your session.");
    }
  })();
});

export default router;
