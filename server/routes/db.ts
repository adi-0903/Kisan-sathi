import crypto from "crypto";
import { Router, type Response } from "express";
import { eq, and, or, sql } from "drizzle-orm";
import { db } from "../../src/db/index.js";
import { appData, productsTable, ordersTable } from "../../src/db/schema.js";
import { requireAuth, type AuthenticatedRequest } from "../middleware/auth";
import {
  dbAggregateLimiters,
  dbDeleteLimiters,
  dbReadLimiters,
  dbWriteLimiters,
} from "../middleware/rateLimiter";
import { validateBody, validateQuery } from "../middleware/validate";
import { escapeLikePattern } from "../validation/common";
import {
  dbAddBodySchema,
  dbAggregateQuerySchema,
  dbDeleteBodySchema,
  dbGetSchema,
  dbListQuerySchema,
  dbSetBodySchema,
  dbUpdateBodySchema,
} from "../validation/schemas";
import {
  acquireUserIdentityLock,
  findUserConflict,
  formatCanonicalPhone,
  mapUserUniqueViolation,
  normalizeEmailKey,
  stripSensitiveUserFields,
} from "../utils/users";
import { asyncHandler, createSecureId } from "../utils/security";
import { createErrorResponse, sendSafeServerError } from "../utils/errors";

function isPgUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  return e?.code === "23505" || e?.cause?.code === "23505";
}

function getAuthedUid(req: unknown): string {
  return (req as AuthenticatedRequest).auth?.uid || "";
}

function toPublicFarmerProfile(docId: string, raw: Record<string, unknown>): Record<string, unknown> {
  // Derive an opaque directory ID so phone-based user docIds are never exposed
  const publicId = `farm_${crypto.createHash("sha256").update(docId).digest("hex").slice(0, 12)}`;
  return {
    id: publicId,
    uid: publicId,
    name: raw.name || "Farmer",
    role: raw.role || "supplier",
    village: raw.village || "",
    district: raw.district || "",
    state: raw.state || "",
    landSize: raw.landSize || "",
    certified: Boolean(raw.certified),
    ...(raw.rating !== undefined && raw.rating !== null ? { rating: raw.rating } : {}),
  };
}

function toPublicSponsoredAsset(item: Record<string, unknown>): Record<string, unknown> {
  return {
    id: item.id,
    name: item.name,
    variety: item.variety,
    breed: item.breed,
    area: item.area,
    status: item.status,
    isSponsored: true,
    sponsorshipPrice: item.sponsorshipPrice,
  };
}

function stripProtectedUserFields(data: Record<string, unknown>): Record<string, unknown> {
  const { role: _role, certified: _cert, rating: _rating, pin: _pin, ...allowed } = data;
  return allowed;
}

function parseJsonObject(raw: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

const router = Router();

// Apply tiered rate limiting (per-IP + per-user) and strict signed-session auth
router.use(["/list", "/query/list", "/get", "/query/get"], ...dbReadLimiters);
router.use(["/aggregate", "/query/aggregate"], ...dbAggregateLimiters);
router.use(["/set", "/add", "/update"], ...dbWriteLimiters);
router.use("/delete", ...dbDeleteLimiters);
router.use(requireAuth);

async function handleDbList(collection: unknown, sessionUid: string, res: Response) {
  try {
    if (!collection || typeof collection !== "string") {
      return res.status(400).json(createErrorResponse("Collection name required.", "BAD_REQUEST"));
    }

    // Public product catalog read
    if (collection === "products") {
      const rows = await db.select().from(productsTable);
      return res.json(rows);
    }

    if (!sessionUid) {
      return res.status(401).json(createErrorResponse("Please sign in to continue.", "UNAUTHORIZED"));
    }

    // Orders scoped to buyer or supplier
    if (collection === "orders") {
      const rows = await db.select().from(ordersTable).where(
        or(
          eq(ordersTable.buyerId, sessionUid),
          eq(ordersTable.supplierId, sessionUid)
        )
      );
      return res.json(rows);
    }

    // User directory returns ONLY non-PII public farmer fields (never email/phone)
    if (collection === "users") {
      const rows = await db.select().from(appData).where(eq(appData.collection, "users"));
      const items = rows
        .map((r: { docId: string; data: string }) => {
          const parsed = parseJsonObject(r.data);
          if (!parsed || parsed.role === "consumer") return null;
          return toPublicFarmerProfile(r.docId, parsed);
        })
        .filter(Boolean);
      return res.json(items);
    }

    // User-owned sync state scoped strictly to authenticated UID prefix
    if (collection === "sync_state") {
      const escapedPrefix = `${escapeLikePattern(sessionUid)}\\_%`;
      const rows = await db.select().from(appData).where(
        and(
          eq(appData.collection, "sync_state"),
          sql`${appData.docId} LIKE ${escapedPrefix} ESCAPE '\\'`
        )
      );
      const items = rows
        .map((r: { docId: string; data: string }) => {
          const parsed = parseJsonObject(r.data);
          return parsed ? { ...parsed, id: r.docId, uid: r.docId } : null;
        })
        .filter(Boolean);
      return res.json(items);
    }

    // Subscriptions scoped strictly to consumer or farmer owner
    if (collection === "subscriptions") {
      const rows = await db.select().from(appData).where(eq(appData.collection, "subscriptions"));
      const items = rows
        .map((r: { docId: string; data: string }) => {
          const parsed = parseJsonObject(r.data);
          if (!parsed) return null;
          if (parsed.consumerId !== sessionUid && parsed.farmerId !== sessionUid) return null;
          return { ...parsed, id: r.docId, uid: r.docId };
        })
        .filter(Boolean);
      return res.json(items);
    }

    // Transport requests scoped strictly to owning farmer
    if (collection === "transport_requests") {
      const rows = await db.select().from(appData).where(eq(appData.collection, "transport_requests"));
      const items = rows
        .map((r: { docId: string; data: string }) => {
          const parsed = parseJsonObject(r.data);
          if (!parsed || parsed.farmerId !== sessionUid) return null;
          return { ...parsed, id: r.docId, uid: r.docId };
        })
        .filter(Boolean);
      return res.json(items);
    }

    return res.status(403).json(createErrorResponse("Access to this collection is not allowed.", "FORBIDDEN"));
  } catch (err: unknown) {
    return sendSafeServerError(res, "db.list", err, "Unable to load data right now. Please try again.");
  }
}

async function handleDbAggregate(keySuffix: unknown, res: Response) {
  try {
    if (!keySuffix || typeof keySuffix !== "string") {
      return res.status(400).json(createErrorResponse("keySuffix required.", "BAD_REQUEST"));
    }

    const escapedSuffix = `%${escapeLikePattern(keySuffix)}`;
    const rows = await db.select().from(appData).where(
      and(
        eq(appData.collection, "sync_state"),
        sql`${appData.docId} LIKE ${escapedSuffix} ESCAPE '\\'`
      )
    );

    // Expose ONLY public sponsored items with safe display fields (no private farm records)
    const sponsoredItems: Array<Record<string, unknown>> = [];
    rows.forEach((r: { docId: string; data: string }) => {
      try {
        const parsed = JSON.parse(r.data) as unknown;
        const dataArr = Array.isArray(parsed)
          ? parsed
          : (parsed && typeof parsed === "object" && "value" in parsed && Array.isArray((parsed as { value: unknown }).value))
            ? (parsed as { value: unknown[] }).value
            : null;
        if (dataArr) {
          for (const entry of dataArr) {
            if (entry && typeof entry === "object" && (entry as { isSponsored?: unknown }).isSponsored === true) {
              sponsoredItems.push(toPublicSponsoredAsset(entry as Record<string, unknown>));
            }
          }
        }
      } catch {}
    });

    return res.json(sponsoredItems);
  } catch (err: unknown) {
    return sendSafeServerError(res, "db.aggregate", err, "Unable to load data right now. Please try again.");
  }
}

async function handleDbGet(collection: unknown, docId: unknown, sessionUid: string, res: Response) {
  try {
    if (!collection || typeof collection !== "string" || !docId || typeof docId !== "string") {
      return res.status(400).json(createErrorResponse("Collection and docId required.", "BAD_REQUEST"));
    }

    if (collection === "products") {
      const [row] = await db.select().from(productsTable).where(eq(productsTable.id, docId));
      if (!row) return res.status(404).json(createErrorResponse("Record not found.", "NOT_FOUND"));
      return res.json(row);
    }

    if (!sessionUid) {
      return res.status(401).json(createErrorResponse("Please sign in to continue.", "UNAUTHORIZED"));
    }

    if (collection === "orders") {
      const [row] = await db.select().from(ordersTable).where(eq(ordersTable.id, docId));
      if (!row) return res.status(404).json(createErrorResponse("Record not found.", "NOT_FOUND"));
      if (row.buyerId !== sessionUid && row.supplierId !== sessionUid) {
        return res.status(403).json(createErrorResponse("You do not have permission to view this order.", "FORBIDDEN"));
      }
      return res.json(row);
    }

    if (collection === "users" && docId !== sessionUid) {
      return res.status(403).json(createErrorResponse("You do not have permission to view this account.", "FORBIDDEN"));
    }

    if (collection === "sync_state" && !docId.startsWith(`${sessionUid}_`)) {
      return res.status(403).json(createErrorResponse("You do not have permission to view this data.", "FORBIDDEN"));
    }

    const [row] = await db.select().from(appData).where(eq(appData.id, `${collection}:${docId}`));
    if (!row) {
      return res.status(404).json(createErrorResponse("Record not found.", "NOT_FOUND"));
    }

    const parsed = parseJsonObject(row.data);
    if (!parsed) {
      return sendSafeServerError(res, "db.get.parse", new Error("Invalid stored JSON"), "Unable to load this record right now.");
    }

    if (collection === "subscriptions" && parsed.consumerId !== sessionUid && parsed.farmerId !== sessionUid) {
      return res.status(403).json(createErrorResponse("You do not have permission to view this subscription.", "FORBIDDEN"));
    }

    if (collection === "transport_requests" && parsed.farmerId !== sessionUid) {
      return res.status(403).json(createErrorResponse("You do not have permission to view this request.", "FORBIDDEN"));
    }

    const safe = collection === "users" ? stripSensitiveUserFields(parsed) : parsed;
    return res.json({ ...safe, id: row.docId, uid: row.docId });
  } catch (err: unknown) {
    return sendSafeServerError(res, "db.get", err, "Unable to load data right now. Please try again.");
  }
}

router.get("/list", validateQuery(dbListQuerySchema), asyncHandler(async (req, res) => {
  await handleDbList(req.query.collection, getAuthedUid(req), res);
}));

router.post("/query/list", validateBody(dbListQuerySchema), asyncHandler(async (req, res) => {
  await handleDbList(req.body?.collection, getAuthedUid(req), res);
}));

router.get("/aggregate", validateQuery(dbAggregateQuerySchema), asyncHandler(async (req, res) => {
  await handleDbAggregate(req.query.keySuffix, res);
}));

router.post("/query/aggregate", validateBody(dbAggregateQuerySchema), asyncHandler(async (req, res) => {
  await handleDbAggregate(req.body?.keySuffix, res);
}));

router.get("/get", validateQuery(dbGetSchema), asyncHandler(async (req, res) => {
  await handleDbGet(req.query.collection, req.query.docId, getAuthedUid(req), res);
}));

router.post("/query/get", validateBody(dbGetSchema), asyncHandler(async (req, res) => {
  await handleDbGet(req.body?.collection, req.body?.docId, getAuthedUid(req), res);
}));

router.post("/set", validateBody(dbSetBodySchema), asyncHandler(async (req, res) => {
  try {
    const { collection, docId, data } = req.body as {
      collection: string;
      docId: string;
      data: Record<string, unknown>;
    };
    const sessionUid = getAuthedUid(req);
    if (!sessionUid) {
      return res.status(401).json(createErrorResponse("Please sign in to continue.", "UNAUTHORIZED"));
    }

    const now = new Date().toISOString();

    if (collection === "products") {
      const [existing] = await db.select().from(productsTable).where(eq(productsTable.id, docId));
      if (existing && existing.supplierId !== sessionUid) {
        return res.status(403).json(createErrorResponse("Only the product supplier can edit this listing.", "FORBIDDEN"));
      }
      const ownerId = existing ? existing.supplierId : sessionUid;
      await db.insert(productsTable).values({
        id: docId,
        supplierId: ownerId,
        name: data.name as string,
        category: data.category as string,
        price: data.price as number,
        unit: data.unit as string,
        quantity: (data.quantity as number | null | undefined) ?? null,
        isAgriInput: Boolean(data.isAgriInput),
        status: (data.status as string | undefined) || "Listed",
        image: (data.image as string | null | undefined) ?? null,
        description: (data.description as string | null | undefined) ?? null,
        farmerName: (data.farmerName as string | null | undefined) ?? null,
        certified: Boolean(data.certified),
        createdAt: (data.createdAt as string | undefined) || now,
        updatedAt: now,
      }).onConflictDoUpdate({
        target: productsTable.id,
        set: {
          supplierId: ownerId,
          name: data.name as string,
          category: data.category as string,
          price: data.price as number,
          unit: data.unit as string,
          quantity: (data.quantity as number | null | undefined) ?? null,
          isAgriInput: Boolean(data.isAgriInput),
          status: (data.status as string | undefined) || "Listed",
          image: (data.image as string | null | undefined) ?? null,
          description: (data.description as string | null | undefined) ?? null,
          farmerName: (data.farmerName as string | null | undefined) ?? null,
          updatedAt: now,
        },
      });
      return res.json({ success: true });
    }

    if (collection === "orders") {
      const [existing] = await db.select().from(ordersTable).where(eq(ordersTable.id, docId));
      if (existing && existing.buyerId !== sessionUid && existing.supplierId !== sessionUid) {
        return res.status(403).json(createErrorResponse("You do not have permission to modify this order.", "FORBIDDEN"));
      }
      if (existing && existing.buyerId === sessionUid && existing.supplierId !== sessionUid) {
        return res.status(403).json(createErrorResponse("Buyers cannot overwrite order totals or payment status.", "FORBIDDEN"));
      }
      const buyerId = existing ? existing.buyerId : sessionUid;
      const supplierId = existing ? existing.supplierId : ((data.supplierId as string | null | undefined) ?? null);
      await db.insert(ordersTable).values({
        id: docId,
        buyerId,
        buyerName: (data.buyerName as string | null | undefined) ?? null,
        buyerPhone: (data.buyerPhone as string | null | undefined) ?? null,
        deliveryAddress: (data.deliveryAddress as string | null | undefined) ?? null,
        supplierId,
        totalAmount: data.totalAmount as number,
        isGroupBuy: Boolean(data.isGroupBuy),
        societyCode: (data.societyCode as string | null | undefined) ?? null,
        status: existing ? ((data.status as string | undefined) || existing.status) : "Pending",
        paymentStatus: existing ? ((data.paymentStatus as string | undefined) || existing.paymentStatus) : "Pending",
        isAgriInput: Boolean(data.isAgriInput),
        items: (data.items as unknown[]) || [],
        createdAt: (data.createdAt as string | undefined) || now,
        updatedAt: now,
      }).onConflictDoUpdate({
        target: ordersTable.id,
        set: {
          status: (data.status as string | undefined) || existing?.status || "Pending",
          paymentStatus: (data.paymentStatus as string | undefined) || existing?.paymentStatus || "Pending",
          updatedAt: now,
        },
      });
      return res.json({ success: true });
    }

    if (collection === "sync_state") {
      if (!docId.startsWith(`${sessionUid}_`)) {
        return res.status(403).json(createErrorResponse("You do not have permission to modify this data.", "FORBIDDEN"));
      }
      await db.insert(appData).values({
        id: `${collection}:${docId}`,
        collection,
        docId,
        data: JSON.stringify({ value: data.value, updatedAt: now }),
        createdAt: now,
        updatedAt: now,
      }).onConflictDoUpdate({
        target: appData.id,
        set: {
          data: JSON.stringify({ value: data.value, updatedAt: now }),
          updatedAt: now,
        },
      });
      return res.json({ success: true });
    }

    if (collection === "users") {
      if (docId !== sessionUid) {
        return res.status(403).json(createErrorResponse("You do not have permission to edit this account.", "FORBIDDEN"));
      }
      const safeData = stripProtectedUserFields(data);
      const normalizedEmail = safeData.email !== undefined ? normalizeEmailKey(String(safeData.email || "")) : undefined;
      const normalizedPhone = safeData.phone !== undefined ? formatCanonicalPhone(String(safeData.phone || "")) : undefined;

      const writeResult = await db.transaction(async (tx) => {
        await acquireUserIdentityLock(tx);

        const conflict = await findUserConflict(tx, {
          phone: normalizedPhone,
          email: normalizedEmail,
          excludeDocId: docId,
        });
        if (conflict.phoneConflict || conflict.emailConflict) {
          return { conflict };
        }

        const [existingRow] = await tx.select().from(appData).where(eq(appData.id, `users:${docId}`));
        const existingData = existingRow ? (parseJsonObject(existingRow.data) ?? {}) : {};

        const payload: Record<string, unknown> = {
          ...existingData,
          ...safeData,
          uid: docId,
          id: docId,
          role: existingData.role || "supplier",
          certified: Boolean(existingData.certified),
          ...(existingData.rating !== undefined ? { rating: existingData.rating } : {}),
          ...(normalizedPhone ? { phone: normalizedPhone } : {}),
          ...(safeData.email !== undefined ? { email: normalizedEmail || null } : {}),
          pin: existingData.pin,
          updatedAt: now,
        };

        await tx.insert(appData).values({
          id: `users:${docId}`,
          collection: "users",
          docId,
          data: JSON.stringify(payload),
          createdAt: String(existingData.createdAt || now),
          updatedAt: now,
        }).onConflictDoUpdate({
          target: appData.id,
          set: {
            data: JSON.stringify(payload),
            updatedAt: now,
          },
        });

        return { ok: true };
      });

      if ("conflict" in writeResult && writeResult.conflict) {
        return res.status(409).json({
          error: writeResult.conflict.error,
          field: writeResult.conflict.field,
        });
      }
      return res.json({ success: true });
    }

    if (collection === "subscriptions") {
      const [existingRow] = await db.select().from(appData).where(eq(appData.id, `subscriptions:${docId}`));
      if (existingRow) {
        const existing = parseJsonObject(existingRow.data);
        if (existing && existing.consumerId !== sessionUid && existing.farmerId !== sessionUid) {
          return res.status(403).json(createErrorResponse("You do not have permission to modify this subscription.", "FORBIDDEN"));
        }
      }
      const docData = { ...data, id: docId, uid: docId, consumerId: sessionUid, updatedAt: now };
      await db.insert(appData).values({
        id: `subscriptions:${docId}`,
        collection: "subscriptions",
        docId,
        data: JSON.stringify(docData),
        createdAt: String(data.createdAt || now),
        updatedAt: now,
      }).onConflictDoUpdate({
        target: appData.id,
        set: { data: JSON.stringify(docData), updatedAt: now },
      });
      return res.json({ success: true });
    }

    if (collection === "transport_requests") {
      const [existingRow] = await db.select().from(appData).where(eq(appData.id, `transport_requests:${docId}`));
      if (existingRow) {
        const existing = parseJsonObject(existingRow.data);
        if (existing && existing.farmerId !== sessionUid) {
          return res.status(403).json(createErrorResponse("You do not have permission to modify this request.", "FORBIDDEN"));
        }
      }
      const docData = { ...data, id: docId, uid: docId, farmerId: sessionUid, updatedAt: now };
      await db.insert(appData).values({
        id: `transport_requests:${docId}`,
        collection: "transport_requests",
        docId,
        data: JSON.stringify(docData),
        createdAt: String(data.createdAt || now),
        updatedAt: now,
      }).onConflictDoUpdate({
        target: appData.id,
        set: { data: JSON.stringify(docData), updatedAt: now },
      });
      return res.json({ success: true });
    }

    return res.status(403).json(createErrorResponse("Access to this collection is not allowed.", "FORBIDDEN"));
  } catch (err: unknown) {
    if (isPgUniqueViolation(err)) {
      const mapped = mapUserUniqueViolation(err);
      return res.status(409).json({ error: mapped.error, field: mapped.field });
    }
    return sendSafeServerError(res, "db.set", err, "Could not save your changes. Please try again.");
  }
}));

router.post("/add", validateBody(dbAddBodySchema), asyncHandler(async (req, res) => {
  try {
    const { collection, data } = req.body as {
      collection: string;
      data: Record<string, unknown>;
    };
    const sessionUid = getAuthedUid(req);
    if (!sessionUid) {
      return res.status(401).json(createErrorResponse("Please sign in to continue.", "UNAUTHORIZED"));
    }

    if (collection === "users") {
      return res.status(403).json(createErrorResponse("Use the registration endpoint to create accounts.", "FORBIDDEN"));
    }

    const docId = createSecureId();
    const now = new Date().toISOString();

    if (collection === "products") {
      await db.insert(productsTable).values({
        id: docId,
        supplierId: sessionUid,
        name: data.name as string,
        category: data.category as string,
        price: data.price as number,
        unit: data.unit as string,
        quantity: (data.quantity as number | null | undefined) ?? null,
        isAgriInput: Boolean(data.isAgriInput),
        status: (data.status as string | undefined) || "Listed",
        image: (data.image as string | null | undefined) ?? null,
        description: (data.description as string | null | undefined) ?? null,
        farmerName: (data.farmerName as string | null | undefined) ?? null,
        certified: false,
        createdAt: now,
        updatedAt: now,
      });
      return res.json({ success: true, id: docId });
    }

    if (collection === "orders") {
      await db.insert(ordersTable).values({
        id: docId,
        buyerId: sessionUid,
        buyerName: (data.buyerName as string | null | undefined) ?? null,
        buyerPhone: (data.buyerPhone as string | null | undefined) ?? null,
        deliveryAddress: (data.deliveryAddress as string | null | undefined) ?? null,
        supplierId: (data.supplierId as string | null | undefined) ?? null,
        totalAmount: data.totalAmount as number,
        isGroupBuy: Boolean(data.isGroupBuy),
        societyCode: (data.societyCode as string | null | undefined) ?? null,
        status: "Pending",
        paymentStatus: "Pending",
        isAgriInput: Boolean(data.isAgriInput),
        items: (data.items as unknown[]) || [],
        createdAt: now,
        updatedAt: now,
      });
      return res.json({ success: true, id: docId });
    }

    if (collection === "subscriptions") {
      const docData = { ...data, id: docId, uid: docId, consumerId: sessionUid, createdAt: now, updatedAt: now };
      await db.insert(appData).values({
        id: `subscriptions:${docId}`,
        collection: "subscriptions",
        docId,
        data: JSON.stringify(docData),
        createdAt: now,
        updatedAt: now,
      });
      return res.json({ success: true, id: docId });
    }

    if (collection === "transport_requests") {
      const docData = { ...data, id: docId, uid: docId, farmerId: sessionUid, status: "Open", createdAt: now, updatedAt: now };
      await db.insert(appData).values({
        id: `transport_requests:${docId}`,
        collection: "transport_requests",
        docId,
        data: JSON.stringify(docData),
        createdAt: now,
        updatedAt: now,
      });
      return res.json({ success: true, id: docId });
    }

    return res.status(403).json(createErrorResponse("Access to this collection is not allowed.", "FORBIDDEN"));
  } catch (err: unknown) {
    if (isPgUniqueViolation(err)) {
      const mapped = mapUserUniqueViolation(err);
      return res.status(409).json({ error: mapped.error, field: mapped.field });
    }
    return sendSafeServerError(res, "db.add", err, "Could not save this item. Please try again.");
  }
}));

router.post("/update", validateBody(dbUpdateBodySchema), asyncHandler(async (req, res) => {
  try {
    const { collection, docId, data } = req.body as {
      collection: string;
      docId: string;
      data: Record<string, unknown>;
    };
    const sessionUid = getAuthedUid(req);
    if (!sessionUid) {
      return res.status(401).json(createErrorResponse("Please sign in to continue.", "UNAUTHORIZED"));
    }

    const now = new Date().toISOString();

    if (collection === "products") {
      const [existing] = await db.select().from(productsTable).where(eq(productsTable.id, docId));
      if (!existing) return res.status(404).json(createErrorResponse("Record not found.", "NOT_FOUND"));
      if (existing.supplierId !== sessionUid) {
        return res.status(403).json(createErrorResponse("Only the product supplier can edit this listing.", "FORBIDDEN"));
      }

      const merged = { ...existing, ...data, supplierId: existing.supplierId, certified: existing.certified };
      await db.update(productsTable).set({
        supplierId: merged.supplierId,
        name: merged.name,
        category: merged.category,
        price: merged.price,
        unit: merged.unit,
        quantity: merged.quantity,
        isAgriInput: merged.isAgriInput,
        status: merged.status,
        image: merged.image,
        description: merged.description,
        farmerName: merged.farmerName,
        certified: merged.certified,
        updatedAt: now,
      }).where(eq(productsTable.id, docId));
      return res.json({ success: true });
    }

    if (collection === "orders") {
      const [existing] = await db.select().from(ordersTable).where(eq(ordersTable.id, docId));
      if (!existing) return res.status(404).json(createErrorResponse("Record not found.", "NOT_FOUND"));
      const isSupplier = existing.supplierId === sessionUid;
      const isBuyer = existing.buyerId === sessionUid;
      if (!isSupplier && !isBuyer) {
        return res.status(403).json(createErrorResponse("You do not have permission to update this order.", "FORBIDDEN"));
      }

      if (!isSupplier) {
        // Buyers can only cancel their own pending order, never alter price/paymentStatus/supplierId
        if (data.status === "Cancelled" && existing.status === "Pending") {
          await db.update(ordersTable).set({ status: "Cancelled", updatedAt: now }).where(eq(ordersTable.id, docId));
          return res.json({ success: true });
        }
        return res.status(403).json(createErrorResponse("Only the supplier can update order status or payment.", "FORBIDDEN"));
      }

      await db.update(ordersTable).set({
        status: (data.status as string | undefined) ?? existing.status,
        paymentStatus: (data.paymentStatus as string | undefined) ?? existing.paymentStatus,
        updatedAt: now,
      }).where(eq(ordersTable.id, docId));
      return res.json({ success: true });
    }

    if (collection === "sync_state") {
      if (!docId.startsWith(`${sessionUid}_`)) {
        return res.status(403).json(createErrorResponse("You do not have permission to update this data.", "FORBIDDEN"));
      }
      const [existing] = await db.select().from(appData).where(eq(appData.id, `sync_state:${docId}`));
      if (!existing) {
        return res.status(404).json(createErrorResponse("Record not found.", "NOT_FOUND"));
      }
      const merged = { ...(parseJsonObject(existing.data) ?? {}), ...data, updatedAt: now };
      await db.update(appData).set({
        data: JSON.stringify(merged),
        updatedAt: now,
      }).where(eq(appData.id, `sync_state:${docId}`));
      return res.json({ success: true });
    }

    if (collection === "users") {
      if (docId !== sessionUid) {
        return res.status(403).json(createErrorResponse("You do not have permission to edit this account.", "FORBIDDEN"));
      }
      const safeData = stripProtectedUserFields(data);
      const normalizedEmail = safeData.email !== undefined ? normalizeEmailKey(String(safeData.email || "")) : undefined;
      const normalizedPhone = safeData.phone !== undefined ? formatCanonicalPhone(String(safeData.phone || "")) : undefined;

      const writeResult = await db.transaction(async (tx) => {
        await acquireUserIdentityLock(tx);

        if (normalizedPhone || normalizedEmail) {
          const conflict = await findUserConflict(tx, {
            phone: normalizedPhone,
            email: normalizedEmail,
            excludeDocId: docId,
          });
          if (conflict.phoneConflict || conflict.emailConflict) {
            return { conflict };
          }
        }

        const [existingRow] = await tx.select().from(appData).where(eq(appData.id, `users:${docId}`));
        if (!existingRow) {
          return { notFound: true };
        }
        const existingData = parseJsonObject(existingRow.data) ?? {};

        const merged = {
          ...existingData,
          ...safeData,
          uid: docId,
          id: docId,
          role: existingData.role || "supplier",
          certified: Boolean(existingData.certified),
          ...(existingData.rating !== undefined ? { rating: existingData.rating } : {}),
          ...(normalizedPhone ? { phone: normalizedPhone } : {}),
          ...(safeData.email !== undefined ? { email: normalizedEmail || null } : {}),
          pin: existingData.pin,
          updatedAt: now,
        };

        await tx.update(appData).set({
          data: JSON.stringify(merged),
          updatedAt: now,
        }).where(eq(appData.id, `users:${docId}`));

        return { ok: true };
      });

      if ("notFound" in writeResult && writeResult.notFound) {
        return res.status(404).json(createErrorResponse("Record not found.", "NOT_FOUND"));
      }
      if ("conflict" in writeResult && writeResult.conflict) {
        return res.status(409).json({
          error: writeResult.conflict.error,
          field: writeResult.conflict.field,
        });
      }
      return res.json({ success: true });
    }

    if (collection === "subscriptions") {
      const [existing] = await db.select().from(appData).where(eq(appData.id, `subscriptions:${docId}`));
      if (!existing) return res.status(404).json(createErrorResponse("Record not found.", "NOT_FOUND"));
      const parsed = parseJsonObject(existing.data);
      if (!parsed || (parsed.consumerId !== sessionUid && parsed.farmerId !== sessionUid)) {
        return res.status(403).json(createErrorResponse("You do not have permission to update this subscription.", "FORBIDDEN"));
      }
      const merged = { ...parsed, ...data, consumerId: parsed.consumerId, farmerId: parsed.farmerId, updatedAt: now };
      await db.update(appData).set({ data: JSON.stringify(merged), updatedAt: now }).where(eq(appData.id, `subscriptions:${docId}`));
      return res.json({ success: true });
    }

    if (collection === "transport_requests") {
      const [existing] = await db.select().from(appData).where(eq(appData.id, `transport_requests:${docId}`));
      if (!existing) return res.status(404).json(createErrorResponse("Record not found.", "NOT_FOUND"));
      const parsed = parseJsonObject(existing.data);
      if (!parsed || parsed.farmerId !== sessionUid) {
        return res.status(403).json(createErrorResponse("You do not have permission to update this request.", "FORBIDDEN"));
      }
      const merged = { ...parsed, ...data, farmerId: parsed.farmerId, updatedAt: now };
      await db.update(appData).set({ data: JSON.stringify(merged), updatedAt: now }).where(eq(appData.id, `transport_requests:${docId}`));
      return res.json({ success: true });
    }

    return res.status(403).json(createErrorResponse("Access to this collection is not allowed.", "FORBIDDEN"));
  } catch (err: unknown) {
    if (isPgUniqueViolation(err)) {
      const mapped = mapUserUniqueViolation(err);
      return res.status(409).json({ error: mapped.error, field: mapped.field });
    }
    return sendSafeServerError(res, "db.update", err, "Could not update this item. Please try again.");
  }
}));

router.post("/delete", validateBody(dbDeleteBodySchema), asyncHandler(async (req, res) => {
  try {
    const { collection, docId } = req.body as { collection: string; docId: string };
    const sessionUid = getAuthedUid(req);
    if (!sessionUid) {
      return res.status(401).json(createErrorResponse("Please sign in to continue.", "UNAUTHORIZED"));
    }

    if (collection === "products") {
      const [existing] = await db.select().from(productsTable).where(eq(productsTable.id, docId));
      if (!existing) return res.status(404).json(createErrorResponse("Record not found.", "NOT_FOUND"));
      if (existing.supplierId !== sessionUid) {
        return res.status(403).json(createErrorResponse("Only the product supplier can delete this listing.", "FORBIDDEN"));
      }
      await db.delete(productsTable).where(eq(productsTable.id, docId));
      return res.json({ success: true });
    }

    if (collection === "orders") {
      const [existing] = await db.select().from(ordersTable).where(eq(ordersTable.id, docId));
      if (!existing) return res.status(404).json(createErrorResponse("Record not found.", "NOT_FOUND"));
      if (existing.buyerId !== sessionUid && existing.supplierId !== sessionUid) {
        return res.status(403).json(createErrorResponse("You do not have permission to delete this order.", "FORBIDDEN"));
      }
      await db.delete(ordersTable).where(eq(ordersTable.id, docId));
      return res.json({ success: true });
    }

    if (collection === "users") {
      if (docId !== sessionUid) {
        return res.status(403).json(createErrorResponse("You do not have permission to delete this account.", "FORBIDDEN"));
      }
      await db.delete(appData).where(and(eq(appData.collection, "users"), eq(appData.docId, docId)));
      return res.json({ success: true });
    }

    if (collection === "sync_state") {
      if (!docId.startsWith(`${sessionUid}_`)) {
        return res.status(403).json(createErrorResponse("You do not have permission to delete this data.", "FORBIDDEN"));
      }
      await db.delete(appData).where(and(eq(appData.collection, "sync_state"), eq(appData.docId, docId)));
      return res.json({ success: true });
    }

    if (collection === "subscriptions") {
      const [existing] = await db.select().from(appData).where(eq(appData.id, `subscriptions:${docId}`));
      if (!existing) return res.status(404).json(createErrorResponse("Record not found.", "NOT_FOUND"));
      const parsed = parseJsonObject(existing.data);
      if (!parsed || (parsed.consumerId !== sessionUid && parsed.farmerId !== sessionUid)) {
        return res.status(403).json(createErrorResponse("You do not have permission to delete this subscription.", "FORBIDDEN"));
      }
      await db.delete(appData).where(and(eq(appData.collection, "subscriptions"), eq(appData.docId, docId)));
      return res.json({ success: true });
    }

    if (collection === "transport_requests") {
      const [existing] = await db.select().from(appData).where(eq(appData.id, `transport_requests:${docId}`));
      if (!existing) return res.status(404).json(createErrorResponse("Record not found.", "NOT_FOUND"));
      const parsed = parseJsonObject(existing.data);
      if (!parsed || parsed.farmerId !== sessionUid) {
        return res.status(403).json(createErrorResponse("You do not have permission to delete this request.", "FORBIDDEN"));
      }
      await db.delete(appData).where(and(eq(appData.collection, "transport_requests"), eq(appData.docId, docId)));
      return res.json({ success: true });
    }

    return res.status(403).json(createErrorResponse("Access to this collection is not allowed.", "FORBIDDEN"));
  } catch (err: unknown) {
    return sendSafeServerError(res, "db.delete", err, "Could not delete this item. Please try again.");
  }
}));

export default router;
