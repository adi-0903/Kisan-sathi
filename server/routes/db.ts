import { Router } from "express";
import { eq, and, like, or } from "drizzle-orm";
import { db } from "../../src/db/index.js";
import { appData, productsTable, ordersTable } from "../../src/db/schema.js";
import { requireAuth } from "../middleware/auth";
import { dataLimiter } from "../middleware/rateLimiter";
import {
  acquireUserIdentityLock,
  findUserConflict,
  formatCanonicalPhone,
  mapUserUniqueViolation,
  normalizeEmailKey,
  stripSensitiveUserFields,
} from "../utils/users";
import { asyncHandler, createSecureId } from "../utils/security";

function isPgUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  return e?.code === "23505" || e?.cause?.code === "23505";
}

function getErrMsg(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

const router = Router();

// Apply rate limiting and auth middleware to all DB routes
router.use(dataLimiter);
router.use(requireAuth);

import type { Response } from "express";

async function handleDbList(collection: unknown, sessionUid: string, res: Response) {
  try {
    if (!collection || typeof collection !== "string") {
      return res.status(400).json({ error: "Collection name required" });
    }

    if (collection === "products") {
      const rows = await db.select().from(productsTable);
      return res.json(rows);
    }

    if (collection === "orders") {
      const rows = await db.select().from(ordersTable).where(
        or(
          eq(ordersTable.buyerId, sessionUid),
          eq(ordersTable.supplierId, sessionUid)
        )
      );
      return res.json(rows);
    }

    let rows;
    if (collection === "sync_state") {
      rows = await db.select().from(appData).where(
        and(
          eq(appData.collection, collection),
          like(appData.docId, `${sessionUid}_%`)
        )
      );
    } else {
      rows = await db.select().from(appData).where(eq(appData.collection, collection));
    }

    const items = rows
      .map((r: { docId: string; data: string }) => {
        try {
          const parsed = JSON.parse(r.data) as Record<string, unknown>;
          const safe = collection === "users" ? stripSensitiveUserFields(parsed) : parsed;
          return { ...safe, id: r.docId, uid: r.docId };
        } catch {
          return null;
        }
      })
      .filter(Boolean);

    return res.json(items);
  } catch (err: unknown) {
    console.error("Error in /api/db/list:", getErrMsg(err));
    return res.status(500).json({ error: "Database query failed" });
  }
}

async function handleDbAggregate(keySuffix: unknown, res: Response) {
  try {
    if (!keySuffix || typeof keySuffix !== "string") {
      return res.status(400).json({ error: "keySuffix required" });
    }

    const rows = await db.select().from(appData).where(
      and(
        eq(appData.collection, "sync_state"),
        like(appData.docId, `%${keySuffix}`)
      )
    );

    let allItems: Array<Record<string, unknown>> = [];
    rows.forEach((r: { docId: string; data: string }) => {
      try {
        const parsed = JSON.parse(r.data) as unknown;
        const dataArr = Array.isArray(parsed)
          ? parsed
          : (parsed && typeof parsed === "object" && "value" in parsed && Array.isArray((parsed as { value: unknown }).value))
            ? (parsed as { value: unknown[] }).value
            : null;
        if (dataArr) {
          const farmerId = r.docId.replace(keySuffix, "").replace(/_$/, "");
          const enriched = dataArr.map((p: unknown) => ({ ...(p as Record<string, unknown>), _farmerId: farmerId }));
          allItems = allItems.concat(enriched);
        }
      } catch {}
    });

    return res.json(allItems);
  } catch (err: unknown) {
    console.error("Error in /api/db/aggregate:", getErrMsg(err));
    return res.status(500).json({ error: "Database aggregation failed" });
  }
}

async function handleDbGet(collection: unknown, docId: unknown, sessionUid: string, res: Response) {
  try {
    if (!collection || typeof collection !== "string" || !docId || typeof docId !== "string") {
      return res.status(400).json({ error: "Collection and docId required" });
    }

    if (collection === "products") {
      const [row] = await db.select().from(productsTable).where(eq(productsTable.id, docId));
      if (!row) return res.status(404).json({ error: "Document not found" });
      return res.json(row);
    }

    if (collection === "orders") {
      const [row] = await db.select().from(ordersTable).where(eq(ordersTable.id, docId));
      if (!row) return res.status(404).json({ error: "Document not found" });
      if (row.buyerId !== sessionUid && row.supplierId !== sessionUid) {
        return res.status(403).json({ error: "Forbidden: Cannot access other users' orders" });
      }
      return res.json(row);
    }

    const [row] = await db.select().from(appData).where(eq(appData.id, `${collection}:${docId}`));
    if (!row) {
      return res.status(404).json({ error: "Document not found" });
    }

    if (collection === "sync_state" && !docId.startsWith(`${sessionUid}_`)) {
      return res.status(403).json({ error: "Forbidden: Cannot access other users' sync state" });
    }

    try {
      const parsed = JSON.parse(row.data);
      const safe = collection === "users" ? stripSensitiveUserFields(parsed) : parsed;
      return res.json({ ...safe, id: row.docId, uid: row.docId });
    } catch {
      return res.status(500).json({ error: "Failed to parse document data" });
    }
  } catch (err: unknown) {
    console.error("Error in /api/db/get:", getErrMsg(err));
    return res.status(500).json({ error: "Database query failed" });
  }
}

router.get("/list", asyncHandler(async (req, res) => {
  await handleDbList(req.query.collection, req.header("x-session-uid")?.trim() || "", res);
}));

router.post("/query/list", asyncHandler(async (req, res) => {
  await handleDbList(req.body?.collection, req.header("x-session-uid")?.trim() || "", res);
}));

router.get("/aggregate", asyncHandler(async (req, res) => {
  await handleDbAggregate(req.query.keySuffix, res);
}));

router.post("/query/aggregate", asyncHandler(async (req, res) => {
  await handleDbAggregate(req.body?.keySuffix, res);
}));

router.get("/get", asyncHandler(async (req, res) => {
  await handleDbGet(req.query.collection, req.query.docId, req.header("x-session-uid")?.trim() || "", res);
}));

router.post("/query/get", asyncHandler(async (req, res) => {
  await handleDbGet(req.body?.collection, req.body?.docId, req.header("x-session-uid")?.trim() || "", res);
}));

router.post("/set", asyncHandler(async (req, res) => {
  try {
    const { collection, docId, data } = req.body ?? {};
    const sessionUid = req.header("x-session-uid")?.trim() || "";
    if (!collection || !docId || !data) {
      return res.status(400).json({ error: "Collection, docId and data are required" });
    }

    const now = new Date().toISOString();

    if (collection === "products") {
      const [existing] = await db.select().from(productsTable).where(eq(productsTable.id, docId));
      if (existing && existing.supplierId !== sessionUid) {
        return res.status(403).json({ error: "Forbidden: Only the product supplier can edit this listing." });
      }
      const ownerId = existing ? existing.supplierId : (data.supplierId || sessionUid);
      if (ownerId !== sessionUid) {
        return res.status(403).json({ error: "Forbidden: supplierId must match the signed-in user." });
      }
      await db.insert(productsTable).values({
        id: docId,
        supplierId: ownerId,
        name: data.name,
        category: data.category,
        price: data.price,
        unit: data.unit,
        quantity: data.quantity,
        isAgriInput: data.isAgriInput,
        status: data.status,
        image: data.image,
        description: data.description,
        farmerName: data.farmerName,
        certified: data.certified,
        createdAt: data.createdAt || now,
        updatedAt: now,
      }).onConflictDoUpdate({
        target: productsTable.id,
        set: {
          supplierId: ownerId,
          name: data.name,
          category: data.category,
          price: data.price,
          unit: data.unit,
          quantity: data.quantity,
          isAgriInput: data.isAgriInput,
          status: data.status,
          image: data.image,
          description: data.description,
          farmerName: data.farmerName,
          certified: data.certified,
          updatedAt: now,
        },
      });
      return res.json({ success: true });
    }

    if (collection === "orders") {
      const [existing] = await db.select().from(ordersTable).where(eq(ordersTable.id, docId));
      if (existing && existing.buyerId !== sessionUid && existing.supplierId !== sessionUid) {
        return res.status(403).json({ error: "Forbidden: Cannot modify other users' orders." });
      }
      const buyerId = existing ? existing.buyerId : (data.buyerId || sessionUid);
      await db.insert(ordersTable).values({
        id: docId,
        buyerId,
        buyerName: data.buyerName,
        buyerPhone: data.buyerPhone,
        deliveryAddress: data.deliveryAddress,
        supplierId: data.supplierId,
        totalAmount: data.totalAmount,
        isGroupBuy: data.isGroupBuy,
        societyCode: data.societyCode,
        status: data.status,
        paymentStatus: data.paymentStatus,
        isAgriInput: data.isAgriInput,
        items: data.items || [],
        createdAt: data.createdAt || now,
        updatedAt: now,
      }).onConflictDoUpdate({
        target: ordersTable.id,
        set: {
          buyerName: data.buyerName,
          buyerPhone: data.buyerPhone,
          deliveryAddress: data.deliveryAddress,
          supplierId: data.supplierId,
          totalAmount: data.totalAmount,
          isGroupBuy: data.isGroupBuy,
          societyCode: data.societyCode,
          status: data.status,
          paymentStatus: data.paymentStatus,
          isAgriInput: data.isAgriInput,
          items: data.items || [],
          updatedAt: now,
        },
      });
      return res.json({ success: true });
    }

    if (collection === "sync_state" && !String(docId).startsWith(`${sessionUid}_`)) {
      return res.status(403).json({ error: "Forbidden: Cannot modify other users' sync state." });
    }

    if (collection === "users") {
      const normalizedEmail = data.email !== undefined ? normalizeEmailKey(data.email) : undefined;
      const normalizedPhone = data.phone !== undefined ? formatCanonicalPhone(data.phone) : undefined;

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
        let existingData: Record<string, unknown> = {};
        if (existingRow) {
          try {
            existingData = JSON.parse(existingRow.data) as Record<string, unknown>;
          } catch {}
        }

        const payload: Record<string, unknown> = {
          ...existingData,
          ...data,
          uid: docId,
          id: docId,
          ...(normalizedPhone ? { phone: normalizedPhone } : {}),
          ...(data.email !== undefined ? { email: normalizedEmail || null } : {}),
          pin:
            data.pin !== undefined && data.pin !== null && String(data.pin) !== ""
              ? data.pin
              : existingData.pin,
          updatedAt: now,
        };

        await tx.insert(appData).values({
          id: `users:${docId}`,
          collection: "users",
          docId,
          data: JSON.stringify(payload),
          createdAt: existingData.createdAt || data.createdAt || now,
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

    await db.insert(appData).values({
      id: `${collection}:${docId}`,
      collection,
      docId,
      data: JSON.stringify(data),
      createdAt: data.createdAt || now,
      updatedAt: now,
    }).onConflictDoUpdate({
      target: appData.id,
      set: {
        data: JSON.stringify(data),
        updatedAt: now,
      },
    });

    res.json({ success: true });
  } catch (err: unknown) {
    if (isPgUniqueViolation(err)) {
      const mapped = mapUserUniqueViolation(err);
      return res.status(409).json({ error: mapped.error, field: mapped.field });
    }
    console.error("Error in /api/db/set:", getErrMsg(err));
    res.status(500).json({ error: "Database write failed" });
  }
}));

router.post("/add", asyncHandler(async (req, res) => {
  try {
    const { collection, data } = req.body ?? {};
    const sessionUid = req.header("x-session-uid")?.trim() || "";
    if (!collection || !data) {
      return res.status(400).json({ error: "Collection and data are required" });
    }

    const docId = data.id || createSecureId();
    const now = new Date().toISOString();
    const docData = { ...data, id: docId, uid: docId, createdAt: data.createdAt || now };

    if (collection === "products") {
      const ownerId = data.supplierId || sessionUid;
      if (ownerId !== sessionUid) {
        return res.status(403).json({ error: "Forbidden: supplierId must match the signed-in user." });
      }
      await db.insert(productsTable).values({
        id: docId,
        supplierId: ownerId,
        name: data.name,
        category: data.category,
        price: data.price,
        unit: data.unit,
        quantity: data.quantity,
        isAgriInput: data.isAgriInput,
        status: data.status,
        image: data.image,
        description: data.description,
        farmerName: data.farmerName,
        certified: data.certified,
        createdAt: docData.createdAt,
        updatedAt: now,
      });
      return res.json({ success: true, id: docId });
    }

    if (collection === "orders") {
      await db.insert(ordersTable).values({
        id: docId,
        buyerId: data.buyerId || sessionUid,
        buyerName: data.buyerName,
        buyerPhone: data.buyerPhone,
        deliveryAddress: data.deliveryAddress,
        supplierId: data.supplierId,
        totalAmount: data.totalAmount,
        isGroupBuy: data.isGroupBuy,
        societyCode: data.societyCode,
        status: data.status,
        paymentStatus: data.paymentStatus,
        isAgriInput: data.isAgriInput,
        items: data.items || [],
        createdAt: docData.createdAt,
        updatedAt: now,
      });
      return res.json({ success: true, id: docId });
    }

    if (collection === "users") {
      const normalizedEmail = data.email !== undefined ? normalizeEmailKey(data.email) : undefined;
      const normalizedPhone = data.phone !== undefined ? formatCanonicalPhone(data.phone) : undefined;

      const writeResult = await db.transaction(async (tx) => {
        await acquireUserIdentityLock(tx);

        const conflict = await findUserConflict(tx, {
          phone: normalizedPhone,
          email: normalizedEmail,
        });
        if (conflict.phoneConflict || conflict.emailConflict) {
          return { conflict };
        }

        const payload = {
          ...docData,
          ...(normalizedPhone ? { phone: normalizedPhone } : {}),
          ...(data.email !== undefined ? { email: normalizedEmail || null } : {}),
        };

        await tx.insert(appData).values({
          id: `users:${docId}`,
          collection: "users",
          docId,
          data: JSON.stringify(payload),
          createdAt: docData.createdAt,
          updatedAt: now,
        });

        return { ok: true };
      });

      if ("conflict" in writeResult && writeResult.conflict) {
        return res.status(409).json({
          error: writeResult.conflict.error,
          field: writeResult.conflict.field,
        });
      }
      return res.json({ success: true, id: docId });
    }

    await db.insert(appData).values({
      id: `${collection}:${docId}`,
      collection,
      docId,
      data: JSON.stringify(docData),
      createdAt: docData.createdAt,
      updatedAt: now,
    });

    res.json({ success: true, id: docId });
  } catch (err: unknown) {
    if (isPgUniqueViolation(err)) {
      const mapped = mapUserUniqueViolation(err);
      return res.status(409).json({ error: mapped.error, field: mapped.field });
    }
    console.error("Error in /api/db/add:", getErrMsg(err));
    res.status(500).json({ error: "Database write failed" });
  }
}));

router.post("/update", asyncHandler(async (req, res) => {
  try {
    const { collection, docId, data } = req.body ?? {};
    const sessionUid = req.header("x-session-uid")?.trim() || "";
    if (!collection || !docId || !data) {
      return res.status(400).json({ error: "Collection, docId and data are required" });
    }

    const now = new Date().toISOString();

    if (collection === "products") {
      const [existing] = await db.select().from(productsTable).where(eq(productsTable.id, docId));
      if (!existing) return res.status(404).json({ error: "Not found" });
      if (!sessionUid || existing.supplierId !== sessionUid) {
        return res.status(403).json({ error: "Forbidden: Only the product supplier can edit this listing." });
      }

      const merged = { ...existing, ...data, supplierId: existing.supplierId };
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
      if (!existing) return res.status(404).json({ error: "Not found" });
      if (!sessionUid || (existing.buyerId !== sessionUid && existing.supplierId !== sessionUid)) {
        return res.status(403).json({ error: "Forbidden: Only the buyer or supplier can update this order." });
      }

      const merged = { ...existing, ...data };
      await db.update(ordersTable).set({
        buyerName: merged.buyerName,
        buyerPhone: merged.buyerPhone,
        deliveryAddress: merged.deliveryAddress,
        supplierId: existing.supplierId,
        totalAmount: merged.totalAmount,
        isGroupBuy: merged.isGroupBuy,
        societyCode: merged.societyCode,
        status: merged.status,
        paymentStatus: merged.paymentStatus,
        isAgriInput: merged.isAgriInput,
        items: merged.items,
        updatedAt: now,
      }).where(eq(ordersTable.id, docId));
      return res.json({ success: true });
    }

    if (collection === "users") {
      const normalizedEmail = data.email !== undefined ? normalizeEmailKey(data.email) : undefined;
      const normalizedPhone = data.phone !== undefined ? formatCanonicalPhone(data.phone) : undefined;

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
        let existingData: Record<string, unknown> = {};
        if (existingRow) {
          try {
            existingData = JSON.parse(existingRow.data) as Record<string, unknown>;
          } catch {}
        }

        const merged = {
          ...existingData,
          ...data,
          ...(normalizedPhone ? { phone: normalizedPhone } : {}),
          ...(data.email !== undefined ? { email: normalizedEmail || null } : {}),
          pin:
            data.pin !== undefined && data.pin !== null && String(data.pin) !== ""
              ? data.pin
              : existingData.pin,
          updatedAt: now,
        };

        await tx.insert(appData).values({
          id: `users:${docId}`,
          collection: "users",
          docId,
          data: JSON.stringify(merged),
          createdAt: merged.createdAt || now,
          updatedAt: now,
        }).onConflictDoUpdate({
          target: appData.id,
          set: {
            data: JSON.stringify(merged),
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

    const [existing] = await db.select().from(appData).where(eq(appData.id, `${collection}:${docId}`));
    let mergedData = { ...data };
    if (existing) {
      try {
        mergedData = { ...JSON.parse(existing.data), ...data };
      } catch {}
    }

    await db.insert(appData).values({
      id: `${collection}:${docId}`,
      collection,
      docId,
      data: JSON.stringify(mergedData),
      createdAt: mergedData.createdAt || now,
      updatedAt: now,
    }).onConflictDoUpdate({
      target: appData.id,
      set: {
        data: JSON.stringify(mergedData),
        updatedAt: now,
      },
    });

    res.json({ success: true });
  } catch (err: unknown) {
    if (isPgUniqueViolation(err)) {
      const mapped = mapUserUniqueViolation(err);
      return res.status(409).json({ error: mapped.error, field: mapped.field });
    }
    console.error("Error in /api/db/update:", getErrMsg(err));
    res.status(500).json({ error: "Database write failed" });
  }
}));

router.post("/delete", asyncHandler(async (req, res) => {
  try {
    const { collection, docId } = req.body ?? {};
    const sessionUid = req.header("x-session-uid")?.trim() || "";
    if (!collection || !docId) {
      return res.status(400).json({ error: "Collection and docId are required" });
    }

    if (collection === "products") {
      const [existing] = await db.select().from(productsTable).where(eq(productsTable.id, docId));
      if (!existing) return res.status(404).json({ error: "Not found" });
      if (!sessionUid || existing.supplierId !== sessionUid) {
        return res.status(403).json({ error: "Forbidden: Only the product supplier can delete this listing." });
      }
      await db.delete(productsTable).where(eq(productsTable.id, docId));
      return res.json({ success: true });
    }

    if (collection === "orders") {
      const [existing] = await db.select().from(ordersTable).where(eq(ordersTable.id, docId));
      if (!existing) return res.status(404).json({ error: "Not found" });
      if (!sessionUid || (existing.buyerId !== sessionUid && existing.supplierId !== sessionUid)) {
        return res.status(403).json({ error: "Forbidden: Only the buyer or supplier can delete this order." });
      }
      await db.delete(ordersTable).where(eq(ordersTable.id, docId));
      return res.json({ success: true });
    }

    if (collection === "users" && docId !== sessionUid) {
      return res.status(403).json({ error: "Forbidden: Cannot delete another user's account." });
    }

    await db.delete(appData).where(and(eq(appData.collection, collection), eq(appData.docId, docId)));

    res.json({ success: true });
  } catch (err: unknown) {
    console.error("Error in /api/db/delete:", getErrMsg(err));
    res.status(500).json({ error: "Database delete failed" });
  }
}));

export default router;
