import { Router } from "express";
import { db } from "../../src/db/index.js";
import { appData } from "../../src/db/schema.js";
import { hashPin, verifyPin } from "../utils/hash";
import { authLimiter, availabilityLimiter } from "../middleware/rateLimiter";
import {
  acquireUserIdentityLock,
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

const router = Router();

// Pre-check whether a phone number or email is already registered (called before sending OTP)
router.post("/check-availability", availabilityLimiter, (req, res) => {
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
      const msg = err instanceof Error ? err.message : String(err);
      console.error("Availability check error:", msg);
      res.status(500).json({ error: "Failed to check account availability." });
    }
  })();
});

// Atomic user registration enforcing unique normalized phone AND email
router.post("/register", authLimiter, (req, res) => {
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

      const result = await db.transaction(async (tx: typeof db) => {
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

      return res.status(201).json({
        success: true,
        user: stripSensitiveUserFields(result.user),
      });
    } catch (err: unknown) {
      const e = err as { code?: string; message?: string; cause?: { code?: string } } | null;
      console.error("Registration error:", e?.message ?? String(err));
      if (e?.code === "23505" || e?.cause?.code === "23505") {
        const mapped = mapUserUniqueViolation(err);
        return res.status(409).json({
          error: mapped.error,
          field: mapped.field,
          phoneTaken: mapped.field === "phone",
          emailTaken: mapped.field === "email",
        });
      }
      res.status(500).json({ error: "Failed to create account." });
    }
  })();
});

router.post("/verify-pin", authLimiter, (req, res) => {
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
        res.json({ success: true, user: safeUser });
      } else {
        res.status(401).json({ error: "Invalid PIN" });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error("PIN verify error:", msg);
      res.status(500).json({ error: "Verification failed" });
    }
  })();
});

export default router;
