import { Router } from "express";
import crypto from "crypto";
import rateLimit from "express-rate-limit";

const router = Router();

const otpMemoryStore = new Map<string, { code: string; expiresAt: number; attempts: number }>();

const MAX_VERIFY_ATTEMPTS = 5;
const OTP_TTL_MS = 5 * 60 * 1000;

const otpSendLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 8,
  standardHeaders: true,
  legacyHeaders: false,
  validate: {
    trustProxy: false,
    xForwardedForHeader: false,
    forwardedHeader: false,
  },
  message: { error: "Too many OTP requests. Please wait a minute and try again." },
});

const otpVerifyLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  validate: {
    trustProxy: false,
    xForwardedForHeader: false,
    forwardedHeader: false,
  },
  message: { error: "Too many verification attempts. Please wait a minute." },
});

function sanitizePhoneForOtp(phone: string): string {
  if (!phone) return "";
  let clean = phone.replace(/\D/g, "");
  if (clean.length > 10 && clean.startsWith("91")) {
    clean = clean.substring(2);
  }
  return clean;
}

function sanitizeEmail(email: string): string {
  return String(email || "").trim().toLowerCase();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function cleanupExpiredOtps() {
  const now = Date.now();
  for (const [key, entry] of otpMemoryStore.entries()) {
    if (entry.expiresAt < now) {
      otpMemoryStore.delete(key);
    }
  }
}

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

  const greetingName = recipientName?.trim() ? ` ${recipientName.trim()}` : "";
  const htmlContent = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; background:#f4f7f2; padding:24px; color:#1c2b1e;">
      <div style="max-width:460px; margin:0 auto; background:#ffffff; border-radius:20px; overflow:hidden; border:1px solid #d9e8d7; box-shadow:0 8px 24px rgba(5,41,26,0.08);">
        <div style="background:linear-gradient(135deg,#0d5738 0%,#05291a 100%); padding:24px; text-align:center;">
          <div style="font-size:24px; font-weight:800; color:#ffffff; letter-spacing:-0.4px;">Kisan <span style="color:#fbbf24;">Saathi</span></div>
          <div style="font-size:12px; color:#d1fae5; margin-top:4px;">Har Kisan Ka Smart Saathi</div>
        </div>
        <div style="padding:28px 24px; text-align:center;">
          <p style="font-size:15px; margin:0 0 8px;">Hello${greetingName},</p>
          <p style="font-size:14px; color:#4b5563; margin:0 0 22px;">Use the verification code below to continue on Kisan Saathi:</p>
          <div style="display:inline-block; background:#edf7eb; border:2px solid #0c6b43; border-radius:14px; padding:14px 28px; font-size:32px; font-weight:900; letter-spacing:8px; color:#05291a;">${otpCode}</div>
          <p style="font-size:12px; color:#6b7280; margin:20px 0 0;">This code expires in <strong>5 minutes</strong>. Never share it with anyone.</p>
        </div>
        <div style="background:#f8faf7; padding:12px 24px; text-align:center; font-size:11px; color:#9ca3af; border-top:1px solid #eef2ec;">
          If you didn't request this code, you can safely ignore this email.
        </div>
      </div>
    </div>
  `;

  try {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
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
        textContent: `Your Kisan Saathi verification code is ${otpCode}. It expires in 5 minutes. Do not share this code.`,
      }),
    });

    if (response.ok) {
      return { success: true };
    }

    const errData: any = await response.json().catch(() => ({}));
    const message = errData?.message || `Brevo HTTP ${response.status}`;
    console.error(`Brevo Email Error: ${response.status} - ${message}`);
    return { success: false, error: message };
  } catch (err: any) {
    console.error("Error calling Brevo API:", err);
    return { success: false, error: err.message || String(err) };
  }
}

async function sendFast2SMS(tenDigitPhone: string, body: string): Promise<{ success: boolean; error?: string }> {
  const apiKey = process.env.FAST2SMS_API_KEY;
  if (!apiKey) {
    return { success: false, error: "FAST2SMS_API_KEY is not configured." };
  }

  try {
    const response = await fetch("https://www.fast2sms.com/dev/bulkV2", {
      method: "POST",
      headers: {
        Authorization: apiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        route: "q",
        message: body,
        numbers: tenDigitPhone,
      }),
    });

    const data: any = await response.json().catch(() => ({}));
    if (response.ok && data?.return === true) {
      return { success: true };
    }

    const message = Array.isArray(data?.message)
      ? data.message.join(", ")
      : data?.message || `Fast2SMS HTTP ${response.status}`;
    console.error(`Fast2SMS Error: ${response.status} - ${message}`);
    return { success: false, error: message };
  } catch (err: any) {
    console.error("Error calling Fast2SMS API:", err);
    return { success: false, error: err.message || String(err) };
  }
}

router.get("/phone-email-config", (_req, res) => {
  const clientId = process.env.PHONE_EMAIL_CLIENT_ID?.trim() || "";
  res.json({
    enabled: Boolean(clientId),
    clientId: clientId || null,
  });
});

router.post("/verify-phone-email", otpVerifyLimiter, async (req, res) => {
  try {
    const { userJsonUrl, expectedPhone } = req.body ?? {};
    if (typeof userJsonUrl !== "string" || !userJsonUrl.trim()) {
      return res.status(400).json({ error: "Missing Phone.email verification URL." });
    }

    let parsed: URL;
    try {
      parsed = new URL(userJsonUrl.trim());
    } catch {
      return res.status(400).json({ error: "Invalid verification URL format." });
    }

    // Strict SSRF allowlist: only fetch from official Phone.email HTTPS JSON host
    if (parsed.protocol !== "https:" || parsed.hostname !== "user.phone.email") {
      return res.status(400).json({ error: "Untrusted verification URL host." });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    let response: Response;
    try {
      response = await fetch(parsed.toString(), { signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      return res.status(502).json({ error: "Failed to verify phone token with Phone.email." });
    }

    const data = (await response.json()) as {
      user_country_code?: string;
      user_phone_number?: string;
      user_first_name?: string;
      user_last_name?: string;
    };

    const rawPhone = String(data?.user_phone_number || "").replace(/\D/g, "");
    const countryCode = String(data?.user_country_code || "91").replace(/\D/g, "");
    if (!rawPhone || rawPhone.length < 7) {
      return res.status(400).json({ error: "Phone.email response did not contain a valid phone number." });
    }

    if (typeof expectedPhone === "string" && expectedPhone.trim()) {
      const expDigits = expectedPhone.replace(/\D/g, "");
      if (expDigits.length >= 10 && rawPhone.slice(-10) !== expDigits.slice(-10)) {
        return res.status(400).json({
          error: `Verified number (+${countryCode} ${rawPhone}) does not match the phone number you entered.`,
        });
      }
    }

    return res.json({
      success: true,
      countryCode: `+${countryCode}`,
      phoneNumber: rawPhone,
      verifiedPhone: `+${countryCode}${rawPhone}`,
    });
  } catch (err: any) {
    console.warn("[otp] Phone.email verification failed:", err?.message || err);
    return res.status(500).json({ error: "Failed to verify phone number with Phone.email." });
  }
});

async function sendTwilioSMS(toPhone: string, body: string): Promise<{ success: boolean; error?: string }> {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const fromNumber = process.env.TWILIO_PHONE_NUMBER;

  if (!accountSid || !authToken || !fromNumber) {
    return { success: false, error: "Twilio credentials are not configured." };
  }

  let formattedTo = toPhone.replace(/\D/g, "");
  if (formattedTo.length === 10) formattedTo = "91" + formattedTo;
  if (!formattedTo.startsWith("+")) formattedTo = "+" + formattedTo;

  const url = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`;
  const authHeader = "Basic " + Buffer.from(`${accountSid}:${authToken}`).toString("base64");

  const params = new URLSearchParams();
  params.append("To", formattedTo);
  params.append("From", fromNumber);
  params.append("Body", body);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
    });

    if (response.ok) return { success: true };

    const errText = await response.text();
    let message = errText;
    try {
      const parsed = JSON.parse(errText);
      message = parsed.message || errText;
    } catch (_) {}
    console.error(`Twilio SMS Error: ${response.status} - ${message}`);
    return { success: false, error: message };
  } catch (err: any) {
    console.error("Error calling Twilio SMS API:", err);
    return { success: false, error: err.message || String(err) };
  }
}

router.post("/send", otpSendLimiter, async (req, res) => {
  try {
    const { phone, email, name } = req.body;
    cleanupExpiredOtps();

    const otpCode = crypto.randomInt(100000, 1000000).toString();
    const expiresAt = Date.now() + OTP_TTL_MS;

    // 1. Primary: Brevo Transactional Email OTP (300 free real emails/day)
    if (email && typeof email === "string" && email.trim()) {
      const cleanedEmail = sanitizeEmail(email);
      if (!isValidEmail(cleanedEmail)) {
        return res.status(400).json({ error: "Please enter a valid email address" });
      }

      const key = `email:${cleanedEmail}`;
      otpMemoryStore.set(key, { code: otpCode, expiresAt, attempts: 0 });

      if (process.env.BREVO_API_KEY && process.env.BREVO_SENDER_EMAIL) {
        const result = await sendBrevoEmailOtp(cleanedEmail, otpCode, typeof name === "string" ? name : undefined);
        if (result.success) {
          return res.json({
            success: true,
            mode: "brevo",
            channel: "email",
            message: "Verification code sent to your email!",
          });
        }
        otpMemoryStore.delete(key);
        return res.status(502).json({
          error: `Failed to send verification email: ${result.error || "Unknown email error."}`,
        });
      }

      otpMemoryStore.delete(key);
      return res.status(503).json({
        error: "Email OTP service is not configured. Set BREVO_API_KEY and BREVO_SENDER_EMAIL.",
      });
    }

    // 2. Fallback SMS OTP: Fast2SMS → Twilio
    if (!phone || typeof phone !== "string") {
      return res.status(400).json({ error: "Email address or phone number is required" });
    }

    const sanitized = sanitizePhoneForOtp(phone);
    if (sanitized.length < 10) {
      return res.status(400).json({ error: "Please enter a valid 10-digit mobile number" });
    }

    const key = `phone:${sanitized}`;
    otpMemoryStore.set(key, { code: otpCode, expiresAt, attempts: 0 });
    const messageBody = `Kisan Saathi: Your OTP verification code is ${otpCode}. Valid for 5 mins. Please do not share this code.`;

    if (process.env.FAST2SMS_API_KEY) {
      const result = await sendFast2SMS(sanitized, messageBody);
      if (result.success) {
        return res.json({
          success: true,
          mode: "fast2sms",
          channel: "sms",
          message: "Verification code sent to your phone!",
        });
      }
      otpMemoryStore.delete(key);
      return res.status(502).json({
        error: `Failed to deliver verification SMS: ${result.error || "Unknown delivery error."}`,
      });
    }

    const isTwilioConfigured = !!(
      process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      process.env.TWILIO_PHONE_NUMBER
    );

    if (isTwilioConfigured) {
      const result = await sendTwilioSMS(phone, messageBody);
      if (result.success) {
        return res.json({
          success: true,
          mode: "twilio",
          channel: "sms",
          message: "Verification code sent to your phone!",
        });
      }
      otpMemoryStore.delete(key);
      return res.status(502).json({
        error: `Failed to deliver verification SMS: ${result.error || "Unknown delivery error."}`,
      });
    }

    otpMemoryStore.delete(key);
    return res.status(503).json({
      error: "OTP service is not configured. Set BREVO_API_KEY, PHONE_EMAIL_CLIENT_ID, or FAST2SMS_API_KEY.",
    });
  } catch (err: any) {
    console.error("Error in /api/otp/send:", err);
    res.status(500).json({ error: "Failed to send verification code." });
  }
});

router.post("/verify", otpVerifyLimiter, async (req, res) => {
  try {
    const { phone, email, code } = req.body;
    if ((!phone && !email) || !code) {
      return res.status(400).json({ error: "Target and verification code are required" });
    }

    const key =
      email && typeof email === "string" && email.trim()
        ? `email:${sanitizeEmail(email)}`
        : `phone:${sanitizePhoneForOtp(String(phone || ""))}`;

    const stored = otpMemoryStore.get(key);

    if (!stored) {
      return res.status(400).json({ error: "No code has been requested or it has expired. Please try again." });
    }

    if (stored.expiresAt < Date.now()) {
      otpMemoryStore.delete(key);
      return res.status(400).json({ error: "Verification code has expired. Please request a new one." });
    }

    stored.attempts += 1;
    if (stored.attempts > MAX_VERIFY_ATTEMPTS) {
      otpMemoryStore.delete(key);
      return res.status(429).json({ error: "Too many incorrect attempts. Please request a new OTP." });
    }

    const submitted = String(code).trim();
    const isMatch =
      submitted.length === stored.code.length &&
      crypto.timingSafeEqual(Buffer.from(submitted), Buffer.from(stored.code));

    if (isMatch) {
      otpMemoryStore.delete(key);
      return res.json({
        success: true,
        message: "Verified successfully!",
      });
    }

    return res.status(400).json({ error: "Incorrect verification code. Please check and try again." });
  } catch (err: any) {
    console.error("Error in /api/otp/verify:", err);
    res.status(500).json({ error: "Failed to verify code." });
  }
});

export default router;
