import { Router } from "express";
import { and, eq, gte, sql } from "drizzle-orm";
import { db } from "../../src/db/index.js";
import { ordersTable, productsTable } from "../../src/db/schema.js";
import { checkoutLimiters } from "../middleware/rateLimiter";
import { requireVerifiedSession, type AuthenticatedRequest } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import { checkoutBodySchema } from "../validation/schemas";
import { createErrorResponse, sendSafeServerError } from "../utils/errors";
import { asyncHandler, createSecureId } from "../utils/security";

const router = Router();

interface CheckoutItemInput {
  productId: string;
  quantity: number;
}

class CheckoutError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 400, code = "BAD_REQUEST") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

router.post("/checkout", requireVerifiedSession, ...checkoutLimiters, validateBody(checkoutBodySchema), asyncHandler(async (req, res) => {
  try {
    const sessionUid = (req as AuthenticatedRequest).auth?.uid;
    if (!sessionUid) {
      return res
        .status(401)
        .json(createErrorResponse("Please sign in to place an order.", "UNAUTHORIZED"));
    }

    const { items, deliveryAddress, buyerPhone, buyerName, isGroupBuy, societyCode } = req.body ?? {};
    const address = typeof deliveryAddress === "string" ? deliveryAddress.trim() : "";
    const phone = typeof buyerPhone === "string" ? buyerPhone.trim() : "";
    const name = typeof buyerName === "string" && buyerName.trim() ? buyerName.trim() : "Farmer";
    const cleanedSocietyCode = typeof societyCode === "string" ? societyCode.trim().slice(0, 60) : "";
    const applyGroupBuy = Boolean(isGroupBuy && cleanedSocietyCode.length >= 2);

    if (!address || address.length < 3 || address.length > 300) {
      return res
        .status(400)
        .json(createErrorResponse("Please enter a valid delivery address.", "INVALID_ADDRESS"));
    }
    if (!phone || phone.replace(/\D/g, "").length < 8 || phone.length > 20) {
      return res
        .status(400)
        .json(createErrorResponse("Please enter a valid contact phone number.", "INVALID_PHONE"));
    }
    if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
      return res
        .status(400)
        .json(createErrorResponse("Cart must contain between 1 and 50 items.", "INVALID_CART"));
    }

    // Aggregate duplicate productId entries cleanly
    const requestedMap = new Map<string, number>();
    for (const raw of items as Partial<CheckoutItemInput>[]) {
      const productId = typeof raw.productId === "string" ? raw.productId.trim() : "";
      const qty = Number(raw.quantity);
      if (!productId || !Number.isInteger(qty) || qty <= 0 || qty > 1000) {
        return res
          .status(400)
          .json(createErrorResponse("Invalid product or quantity in cart.", "INVALID_ITEM"));
      }
      requestedMap.set(productId, (requestedMap.get(productId) || 0) + qty);
    }

    const createdOrders = await db.transaction(async (tx) => {
      const groupedByOrderKey = new Map<
        string,
        {
          supplierId: string;
          isAgriInput: boolean;
          items: Array<{
            productId: string;
            productName: string;
            quantity: number;
            unit: string;
            price: number;
            totalAmount: number;
          }>;
        }
      >();

      for (const [productId, requestedQty] of requestedMap.entries()) {
        const [product] = await tx
          .select()
          .from(productsTable)
          .where(eq(productsTable.id, productId));

        if (!product) {
          throw new CheckoutError(`Product not found or unavailable.`, 404, "PRODUCT_NOT_FOUND");
        }
        if (product.status !== "Listed") {
          throw new CheckoutError(`"${product.name}" is currently out of stock.`, 409, "OUT_OF_STOCK");
        }

        const unitPrice = Number(product.price);
        if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
          throw new CheckoutError(`"${product.name}" has an invalid price.`, 409, "INVALID_PRICE");
        }

        // Atomic conditional stock decrement when stock tracking is enabled
        if (product.quantity !== null && product.quantity !== undefined) {
          const updated = await tx
            .update(productsTable)
            .set({
              quantity: sql`${productsTable.quantity} - ${requestedQty}`,
              status: sql`CASE WHEN ${productsTable.quantity} - ${requestedQty} <= 0 THEN 'Out of Stock' ELSE 'Listed' END`,
              updatedAt: new Date().toISOString(),
            })
            .where(
              and(
                eq(productsTable.id, productId),
                eq(productsTable.status, "Listed"),
                gte(productsTable.quantity, requestedQty)
              )
            )
            .returning({ id: productsTable.id, quantity: productsTable.quantity });

          if (!updated.length) {
            throw new CheckoutError(
              `Insufficient stock for "${product.name}". Please refresh your cart.`,
              409,
              "INSUFFICIENT_STOCK"
            );
          }
        }

        const supplierId = product.supplierId || "agri-business-supplier";
        const isAgriInput = Boolean(product.isAgriInput);
        const lineTotal = Math.round(unitPrice * requestedQty);
        const groupKey = `${supplierId}::${isAgriInput ? "agri" : "d2c"}`;
        const group = groupedByOrderKey.get(groupKey) || { supplierId, isAgriInput, items: [] };
        group.items.push({
          productId: product.id,
          productName: product.name,
          quantity: requestedQty,
          unit: product.unit,
          price: unitPrice,
          totalAmount: lineTotal,
        });
        groupedByOrderKey.set(groupKey, group);
      }

      const nowIso = new Date().toISOString();
      const inserted: Array<{ id: string; supplierId: string; totalAmount: number }> = [];

      for (const { supplierId, isAgriInput, items: orderItems } of groupedByOrderKey.values()) {
        const orderId = createSecureId("ord");
        const subTotal = orderItems.reduce((sum, item) => sum + item.totalAmount, 0);
        const useGroupDiscount = !isAgriInput && applyGroupBuy;
        const serverTotal = useGroupDiscount ? Math.floor(subTotal * 0.85) : subTotal;

        await tx.insert(ordersTable).values({
          id: orderId,
          buyerId: sessionUid,
          buyerName: name.slice(0, 120),
          buyerPhone: phone.slice(0, 20),
          deliveryAddress: address.slice(0, 300),
          supplierId,
          items: orderItems,
          totalAmount: serverTotal,
          isGroupBuy: useGroupDiscount,
          societyCode: useGroupDiscount ? cleanedSocietyCode : null,
          status: "Pending",
          paymentStatus: "Pending",
          isAgriInput,
          createdAt: nowIso,
          updatedAt: nowIso,
        });

        inserted.push({ id: orderId, supplierId, totalAmount: serverTotal });
      }

      return inserted;
    });

    res.status(201).json({
      success: true,
      orders: createdOrders,
      paymentMethod: "Pay on Delivery",
    });
  } catch (err: unknown) {
    if (err instanceof CheckoutError) {
      return res.status(err.status).json(createErrorResponse(err.message, err.code));
    }
    sendSafeServerError(
      res,
      "shop.checkout",
      err,
      "Could not place your order right now. Please try again."
    );
  }
}));

export default router;
