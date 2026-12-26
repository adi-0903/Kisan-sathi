import { Router } from "express";
import crypto from "crypto";
import { db } from "../../src/db/index.js";
import { findUserConflict } from "../utils/users";
import { asyncHandler, escapeHtml, safeExternalFetch } from "../utils/security";
import { createErrorResponse, sendSafeServerError } from "../utils/errors";
import { generateErrorId, logServerError } from "../utils/logger";
import { otpSendLimiters, otpVerifyLimiters, publicConfigLimiters } from "../middleware/rateLimiter";
import { validateBody, validateQuery } from "../middleware/validate";
import {
  emptyQuerySchema,
  otpSendBodySchema,
  otpVerifyBodySchema,
  verifyFirebaseTokenBodySchema,
} from "../validation/schemas";

const router = Router();

import {
  cleanupExpiredOtps,
  deleteOtpCode,
  storeOtpCode,
  verifyStoredOtpCode,
} from "../utils/otpStore";

function sanitizeEmail(email: string): string {
  return String(email || "").trim().toLowerCase();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function normalizePhone(rawPhone: string): string {
  const trimmed = String(rawPhone || "").trim();
  let digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+")) {
    return `+${digits}`;
  }
  if (digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  if (digits.length === 10) {
    return `+91${digits}`;
  }
  if (digits.length === 12 && digits.startsWith("91")) {
    return `+${digits}`;
  }
  return digits ? `+${digits}` : "";
}

// (otp expiry cleanup moved to shared utils/otpStore.ts)

function getFirebaseWebConfig() {
  const apiKey = (process.env.FIREBASE_API_KEY || process.env.VITE_FIREBASE_API_KEY || "").trim();
  const authDomain = (
    process.env.FIREBASE_AUTH_DOMAIN ||
    process.env.VITE_FIREBASE_AUTH_DOMAIN ||
    ""
  ).trim();
  const projectId = (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    ""
  ).trim();
  const appId = (process.env.FIREBASE_APP_ID || process.env.VITE_FIREBASE_APP_ID || "").trim();
  const messagingSenderId = (
    process.env.FIREBASE_MESSAGING_SENDER_ID ||
    process.env.VITE_FIREBASE_MESSAGING_SENDER_ID ||
    ""
  ).trim();
  const storageBucket = (
    process.env.FIREBASE_STORAGE_BUCKET ||
    process.env.VITE_FIREBASE_STORAGE_BUCKET ||
    ""
  ).trim();

  if (!apiKey || !authDomain || !projectId || !appId) {
    return null;
  }

  return {
    apiKey,
    authDomain,
    projectId,
    appId,
    ...(messagingSenderId ? { messagingSenderId } : {}),
    ...(storageBucket ? { storageBucket } : {}),
  };
}

function getPhoneOtpMode(): "sandbox" | "firebase" {
  const raw = String(process.env.PHONE_OTP_MODE || "sandbox").trim().toLowerCase();
  return raw === "firebase" ? "firebase" : "sandbox";
}

// Public OTP mode & config endpoint so switching sandbox <-> firebase requires only an env change
router.get("/config", ...publicConfigLimiters, validateQuery(emptyQuerySchema), (_req, res) => {
  const phoneMode = getPhoneOtpMode();
  const firebaseConfig = phoneMode === "firebase" ? getFirebaseWebConfig() : null;
  return res.json({
    phoneMode,
    emailMode: process.env.BREVO_API_KEY && process.env.BREVO_SENDER_EMAIL ? "brevo" : "unconfigured",
    firebaseConfigured: Boolean(firebaseConfig),
  });
});

// Public Firebase Web config so Render env vars work without a Vite rebuild.
// Note: Firebase Web API keys are public client identifiers, not server secrets.
router.get("/firebase-config", ...publicConfigLimiters, validateQuery(emptyQuerySchema), (_req, res) => {
  const config = getFirebaseWebConfig();
  if (!config) {
    return res.status(503).json(
      createErrorResponse(
        "Phone verification service is temporarily unavailable.",
        "SERVICE_UNAVAILABLE"
      )
    );
  }
  return res.json({ configured: true, config });
});

// Verify a Firebase Phone Auth ID token via Identity Toolkit REST API
router.post("/verify-firebase-token", ...otpVerifyLimiters, validateBody(verifyFirebaseTokenBodySchema), (req, res) => {
  void (async () => {
    try {
      const { idToken, phone } = req.body ?? {};
      if (!idToken || typeof idToken !== "string") {
        return res.status(400).json({ error: "Firebase ID token is required." });
      }

      const config = getFirebaseWebConfig();
      if (!config) {
        return res.status(503).json({
          error: "Firebase Phone Auth is not configured on the server.",
        });
      }

      const lookupUrl = new URL("https://identitytoolkit.googleapis.com/v1/accounts:lookup");
      lookupUrl.searchParams.set("key", config.apiKey);
      const lookupRes = await safeExternalFetch(lookupUrl.toString(), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken }),
        });

      const lookupData = (await lookupRes.json().catch(() => ({}))) as {
        users?: Array<{ phoneNumber?: string; localId?: string }>;
        error?: { message?: string };
      };
      if (!lookupRes.ok || !Array.isArray(lookupData.users) || lookupData.users.length === 0) {
        logServerError(generateErrorId(), "otp.verifyFirebaseToken", lookupData.error?.message || `HTTP ${lookupRes.status}`);
        return res.status(401).json(
          createErrorResponse("Phone verification failed or expired. Please request a new code.", "UNAUTHORIZED")
        );
      }

      const user = lookupData.users[0];
      const verifiedPhone = normalizePhone(String(user.phoneNumber || ""));
      if (!verifiedPhone) {
        return res.status(400).json({ error: "No verified phone number found in Firebase token." });
      }

      if (phone && normalizePhone(String(phone)) !== verifiedPhone) {
        return res.status(400).json({
          error: "Verified phone number does not match the number entered.",
        });
      }

      return res.json({
        success: true,
        channel: "sms",
        phoneNumber: verifiedPhone,
        firebaseUid: user.localId,
        message: "Phone verified successfully!",
      });
    } catch (err: unknown) {
      return sendSafeServerError(
        res,
        "otp.verifyFirebaseToken",
        err,
        "Could not verify your phone number right now. Please try again."
      );
    }
  })();
});

async function sendBrevoEmailOtp(
  toEmail: string,
  otpCode: string,
  recipientName?: string
): Promise<{ success: boolean; error?: string }> {
  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.BREVO_SENDER_EMAIL;
  const senderName = process.env.BREVO_SENDER_NAME || "Kisan Saathi";

  if (!apiKey || !senderEmail) {
    return { success: false, error: "Brevo email credentials are not configured." };
  }

  const greeting = recipientName?.trim()
    ? `Hello ${escapeHtml(recipientName.trim())},`
    : "Hello,";
  const safeOtpCode = escapeHtml(otpCode);
  const htmlContent = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; background:#f4f7f2; padding:24px; color:#1c2b1e;">
      <div style="max-width:460px; margin:0 auto; background:#ffffff; border-radius:20px; overflow:hidden; border:1px solid #d9e8d7; box-shadow:0 8px 24px rgba(5,41,26,0.08);">
        <div style="background:linear-gradient(135deg,#0d5738 0%,#05291a 100%); padding:24px; text-align:center;">
          <div style="font-size:24px; font-weight:800; color:#ffffff; letter-spacing:-0.4px;">Kisan <span style="color:#fbbf24;">Saathi</span></div>
          <div style="font-size:12px; color:#d1fae5; margin-top:4px;">Har Kisan Ka Smart Saathi</div>
        </div>
        <div style="padding:28px 24px; text-align:center;">
          <p style="font-size:15px; margin:0 0 8px;">{{params.greeting}}</p>
          <p style="font-size:14px; color:#4b5563; margin:0 0 22px;">Use the verification code below to continue on Kisan Saathi:</p>
          <div style="display:inline-block; background:#edf7eb; border:2px solid #0c6b43; border-radius:14px; padding:14px 28px; font-size:32px; font-weight:900; letter-spacing:8px; color:#05291a;">{{params.otpCode}}</div>
          <p style="font-size:12px; color:#6b7280; margin:20px 0 0;">This code expires in <strong>5 minutes</strong>. Never share it with anyone.</p>
        </div>
        <div style="background:#f8faf7; padding:12px 24px; text-align:center; font-size:11px; color:#9ca3af; border-top:1px solid #eef2ec;">
          If you didn't request this code, you can safely ignore this email.
        </div>
      </div>
    </div>
  `;

  try {
    const response = await safeExternalFetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": apiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email: toEmail, ...(recipientName?.trim() ? { name: recipientName.trim() } : {}) }],
        subject: `${otpCode} is your Kisan Saathi verification code`,
        htmlContent,
        params: { greeting, otpCode: safeOtpCode },
        textContent: `Your Kisan Saathi verification code is ${otpCode}. It expires in 5 minutes. Do not share this code.`,
      }),
    });

    if (response.ok) {
      return { success: true };
    }

    const errData = (await response.json().catch(() => ({}))) as { message?: string };
    const message = errData.message || `Brevo HTTP ${response.status}`;
    logServerError(generateErrorId(), "otp.brevoSend", `${response.status} - ${message}`);
    return { success: false, error: "Email delivery service is temporarily unavailable." };
  } catch (err: unknown) {
    logServerError(generateErrorId(), "otp.brevoSend", err);
    return { success: false, error: "Email delivery service is temporarily unavailable." };
  }
}

router.post("/send", ...otpSendLimiters, validateBody(otpSendBodySchema), asyncHandler(async (req, res) => {
  try {
    const { email, phone, name, channel } = req.body ?? {};
    cleanupExpiredOtps();

    // Sandbox SMS OTP mode (no real SMS sent — returns a clear test code for dev/testing)
    if (channel === "sms") {
      if (getPhoneOtpMode() !== "sandbox") {
        return res.status(400).json({
          error: "Sandbox SMS OTP is disabled. Use Firebase Phone Auth to verify your phone number.",
        });
      }

      const normalizedPhone = normalizePhone(String(phone || ""));
      if (!/^\+[1-9]\d{9,14}$/.test(normalizedPhone)) {
        return res.status(400).json({ error: "Please enter a valid 10-digit mobile number" });
      }

      if (req.body?.purpose !== "reset") {
        const conflict = await findUserConflict(db, { phone: normalizedPhone });
        if (conflict.phoneConflict) {
          return res.status(409).json({
            error: conflict.error || "An account with this phone number already exists.",
            field: "phone",
          });
        }
      }

      const otpCode = crypto.randomInt(100000, 1000000).toString();
      storeOtpCode(`sms:${normalizedPhone}`, otpCode);

      return res.json({
        success: true,
        mode: "sandbox",
        channel: "sms",
        sandboxCode: otpCode,
        message: "Sandbox test OTP generated (no real SMS sent).",
      });
    }

    if (!email || typeof email !== "string" || !email.trim()) {
      return res.status(400).json({ error: "A valid email address is required." });
    }

    const cleanedEmail = sanitizeEmail(email);
    if (!isValidEmail(cleanedEmail)) {
      return res.status(400).json({ error: "Please enter a valid email address" });
    }

    // Prevent sending signup OTP for an email that is already registered
    if (req.body?.purpose !== "reset" && req.body?.purpose !== "login") {
      const conflict = await findUserConflict(db, { email: cleanedEmail });
      if (conflict.emailConflict) {
        return res.status(409).json({
          error: conflict.error || "An account with this email address is already registered.",
          field: "email",
        });
      }
    }

    const otpCode = crypto.randomInt(100000, 1000000).toString();
    const key = `email:${cleanedEmail}`;
    storeOtpCode(key, otpCode);

    if (process.env.BREVO_API_KEY && process.env.BREVO_SENDER_EMAIL) {
      const result = await sendBrevoEmailOtp(
        cleanedEmail,
        otpCode,
        typeof name === "string" ? name : undefined
      );
      if (result.success) {
        return res.json({
          success: true,
          mode: "brevo",
          channel: "email",
          message: "Verification code sent to your email!",
        });
      }
      deleteOtpCode(key);
      return res.status(502).json(
        createErrorResponse("Could not send the verification email right now. Please try again shortly.", "BAD_GATEWAY")
      );
    }

    deleteOtpCode(key);
    return res.status(503).json(
      createErrorResponse("Email verification service is temporarily unavailable.", "SERVICE_UNAVAILABLE")
    );
  } catch (err: unknown) {
    return sendSafeServerError(res, "otp.send", err, "Could not send verification code. Please try again.");
  }
}));

router.post("/verify", ...otpVerifyLimiters, validateBody(otpVerifyBodySchema), asyncHandler(async (req, res) => {
  try {
    const { email, phone, code, channel } = req.body ?? {};
    const submitted = String(code || "").trim();

    if (channel === "sms" || (!email && !!phone)) {
      if (getPhoneOtpMode() !== "sandbox") {
        return res.status(400).json({ error: "Sandbox SMS OTP is disabled." });
      }
      const normalizedPhone = normalizePhone(String(phone || ""));
      if (!normalizedPhone || !submitted) {
        return res.status(400).json({ error: "Phone number and verification code are required" });
      }
      const key = `sms:${normalizedPhone}`;
      const checked = verifyStoredOtpCode(key, submitted);
      if (checked.ok === false) {
        return res.status(checked.status).json(createErrorResponse(checked.error, checked.status === 429 ? "TOO_MANY_REQUESTS" : "INVALID_OTP"));
      }
      return res.json({
        success: true,
        mode: "sandbox",
        channel: "sms",
        message: "Phone verified (sandbox mode)!",
      });
    }

    if (!email || !code) {
      return res.status(400).json({ error: "Email and verification code are required" });
    }

    const key = `email:${sanitizeEmail(String(email))}`;
    const checked = verifyStoredOtpCode(key, submitted);
    if (checked.ok === false) {
      return res.status(checked.status).json(createErrorResponse(checked.error, checked.status === 429 ? "TOO_MANY_REQUESTS" : "INVALID_OTP"));
    }

    return res.json({
      success: true,
      channel: "email",
      message: "Email verified successfully!",
    });
  } catch (err: unknown) {
    return sendSafeServerError(res, "otp.verify", err, "Could not verify the code right now. Please try again.");
  }
}));

export default router;
