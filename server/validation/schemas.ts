import { z } from "zod";
import {
  collectionSchema,
  docIdSchema,
  emailSchema,
  emptyStrictObject,
  languageSchema,
  MAX_IMAGE_BYTES,
  otpCodeSchema,
  phoneSchema,
  pinSchema,
  roleSchema,
  safeImageUrlSchema,
  syncKeySuffixSchema,
} from "./common";
import { validateBase64Image } from "../utils/fileSecurity";

// --- Health & Public Config ---
export const emptyQuerySchema = emptyStrictObject;

// --- Auth ---
export const checkAvailabilityBodySchema = z
  .object({
    phone: z.union([phoneSchema, z.literal("")]).optional(),
    email: z.union([emailSchema, z.literal("")]).optional(),
  })
  .strict()
  .refine(
    (v) => Boolean(v.phone || v.email),
    "Phone number or email is required."
  );

export const registerBodySchema = z
  .object({
    name: z.string().trim().min(1, "Full name is required.").max(120),
    phone: phoneSchema,
    email: z.union([emailSchema, z.literal(""), z.null()]).optional(),
    pin: pinSchema,
    role: roleSchema.optional(),
    village: z.string().trim().max(120).optional(),
    state: z.string().trim().max(80).optional(),
    district: z.string().trim().max(80).optional(),
    city: z.string().trim().max(80).optional(),
    pincode: z
      .string()
      .trim()
      .regex(/^\d{0,6}$/, "Pincode must be up to 6 digits.")
      .optional(),
    landSize: z.union([z.string().trim().max(20), z.number().finite().min(0).max(100_000)]).optional(),
  })
  .strict();

export const verifyPinBodySchema = z
  .object({
    phone: phoneSchema,
    pin: pinSchema,
  })
  .strict();

export const otpLoginBodySchema = z
  .object({
    email: emailSchema,
    code: otpCodeSchema,
  })
  .strict();

// --- OTP ---
export const otpSendBodySchema = z
  .object({
    channel: z.enum(["email", "sms"]).optional(),
    email: z.union([emailSchema, z.literal("")]).optional(),
    phone: z.union([phoneSchema, z.literal("")]).optional(),
    name: z.string().trim().max(120).optional(),
    purpose: z.enum(["signup", "login", "reset"]).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    const channel = data.channel ?? "email";
    if (channel === "sms" && !data.phone) {
      ctx.addIssue({
        code: "custom",
        path: ["phone"],
        message: "Please enter a valid 10-digit mobile number.",
      });
    }
    if (channel === "email" && !data.email) {
      ctx.addIssue({
        code: "custom",
        path: ["email"],
        message: "A valid email address is required.",
      });
    }
  });

export const otpVerifyBodySchema = z
  .object({
    channel: z.enum(["email", "sms"]).optional(),
    email: z.union([emailSchema, z.literal("")]).optional(),
    phone: z.union([phoneSchema, z.literal("")]).optional(),
    code: otpCodeSchema,
  })
  .strict()
  .superRefine((data, ctx) => {
    const isSms = data.channel === "sms" || (!data.email && Boolean(data.phone));
    if (isSms && !data.phone) {
      ctx.addIssue({
        code: "custom",
        path: ["phone"],
        message: "Phone number is required.",
      });
    }
    if (!isSms && !data.email) {
      ctx.addIssue({
        code: "custom",
        path: ["email"],
        message: "Email address is required.",
      });
    }
  });

export const verifyFirebaseTokenBodySchema = z
  .object({
    idToken: z.string().trim().min(20, "Firebase ID token is required.").max(4096),
    phone: z.union([phoneSchema, z.literal("")]).optional(),
  })
  .strict();

// --- AI ---
export const chatBodySchema = z
  .object({
    prompt: z.string().trim().min(1, "Prompt must be a non-empty string.").max(2000, "Prompt exceeds the maximum length of 2000 characters."),
    language: languageSchema.optional(),
    role: roleSchema.optional(),
  })
  .strict();

export const visionBodySchema = z
  .object({
    imageBase64: z
      .string()
      .min(16, "Image payload is missing or invalid.")
      .max(5_600_000, "Invalid image. Only JPEG, PNG, or WebP files under 4MB are accepted.")
      .superRefine((val, ctx) => {
        const checked = validateBase64Image(val, MAX_IMAGE_BYTES);
        if (checked.ok === false) {
          ctx.addIssue({
            code: "custom",
            message: checked.error,
          });
        }
      }),
    language: languageSchema.optional(),
    role: roleSchema.optional(),
  })
  .strict();

// --- Weather ---
export const weatherQuerySchema = z
  .object({
    lat: z.coerce.number().finite().min(-90).max(90).optional(),
    lon: z.coerce.number().finite().min(-180).max(180).optional(),
    city: z.string().trim().min(1).max(80).optional(),
    state: z.string().trim().min(1).max(80).optional(),
  })
  .strict()
  .refine(
    (q) => (q.lat === undefined) === (q.lon === undefined),
    "Both lat and lon must be provided together."
  );

const forecastItemSchema = z
  .object({
    day: z.string().trim().max(20).optional(),
    date: z.string().trim().max(40).optional(),
    temp: z.number().finite().min(-60).max(70).optional(),
    tempMin: z.number().finite().min(-60).max(70).optional(),
    tempMax: z.number().finite().min(-60).max(70).optional(),
    main: z.string().trim().max(40).optional(),
    condition: z.string().trim().max(40).optional(),
    description: z.string().trim().max(120).optional(),
    windSpeed: z.number().finite().min(0).max(300).optional(),
    rainProb: z.number().finite().min(0).max(100).optional(),
    icon: z.string().trim().max(20).optional(),
  })
  .strict();

export const sprayRecBodySchema = z
  .object({
    forecastData: z.array(forecastItemSchema).max(14),
  })
  .strict();

// --- Market ---
export const marketQuerySchema = z
  .object({
    state: z.string().trim().min(1).max(60).optional(),
    commodity: z.string().trim().min(1).max(60).optional(),
    refresh: z.enum(["true", "false"]).optional(),
  })
  .strict();

// --- Locations ---
export const districtsQuerySchema = z
  .object({
    state: z.string().trim().min(1, "State parameter is required.").max(80),
  })
  .strict();

export const citiesTehsilsQuerySchema = z
  .object({
    state: z.string().trim().min(1, "State parameter is required.").max(80),
    district: z.string().trim().min(1).max(80).optional(),
  })
  .strict();

export const pincodesQuerySchema = z
  .object({
    state: z.string().trim().min(1, "State parameter is required.").max(80),
    district: z.string().trim().min(1).max(80).optional(),
    city: z.string().trim().min(1, "City parameter is required.").max(80),
  })
  .strict();

export const lookupPincodeQuerySchema = z
  .object({
    pincode: z
      .string()
      .trim()
      .regex(/^\d{6}$/, "A valid 6-digit Pincode is required."),
  })
  .strict();

// --- Shop ---
export const checkoutBodySchema = z
  .object({
    items: z
      .array(
        z
          .object({
            productId: docIdSchema,
            quantity: z.number().int().min(1).max(1000),
          })
          .strict()
      )
      .min(1, "Cart must contain at least 1 item.")
      .max(50, "Cart cannot exceed 50 items."),
    deliveryAddress: z.string().trim().min(3, "Please enter a valid delivery address.").max(300),
    buyerPhone: phoneSchema,
    buyerName: z.string().trim().min(1).max(120).optional(),
    isGroupBuy: z.boolean().optional(),
    societyCode: z.string().trim().min(2).max(60).nullable().optional(),
  })
  .strict();

// --- Database ---
export const dbListQuerySchema = z
  .object({
    collection: collectionSchema,
  })
  .strict();

export const dbAggregateQuerySchema = z
  .object({
    keySuffix: syncKeySuffixSchema,
  })
  .strict();

export const dbGetSchema = z
  .object({
    collection: collectionSchema,
    docId: docIdSchema,
  })
  .strict();

export const dbDeleteBodySchema = dbGetSchema;

const isoDateStringSchema = z.string().trim().max(40);
const idOrNumSchema = z.union([docIdSchema, z.number().int().nonnegative()]);

const productDataSchema = z
  .object({
    id: docIdSchema.optional(),
    uid: docIdSchema.optional(),
    supplierId: docIdSchema.optional(),
    name: z.string().trim().min(1).max(160),
    category: z.string().trim().min(1).max(60),
    price: z.number().finite().min(0).max(10_000_000),
    unit: z.string().trim().min(1).max(30),
    quantity: z.number().int().min(0).max(1_000_000).nullable().optional(),
    isAgriInput: z.boolean().optional(),
    status: z.enum(["Listed", "Out of Stock", "Draft"]).optional(),
    image: safeImageUrlSchema.nullable().optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    farmerName: z.string().trim().max(120).nullable().optional(),
    certified: z.boolean().optional(),
    createdAt: isoDateStringSchema.optional(),
    updatedAt: isoDateStringSchema.optional(),
  })
  .strict();

const orderItemDataSchema = z
  .object({
    productId: docIdSchema.optional(),
    productName: z.string().trim().min(1).max(160),
    quantity: z.number().finite().positive().max(100_000),
    unit: z.string().trim().max(30).optional(),
    price: z.number().finite().min(0).max(10_000_000).optional(),
    totalAmount: z.number().finite().min(0).max(100_000_000),
  })
  .strict();

const orderDataSchema = z
  .object({
    id: docIdSchema.optional(),
    uid: docIdSchema.optional(),
    buyerId: docIdSchema.optional(),
    buyerName: z.string().trim().max(120).nullable().optional(),
    buyerPhone: z.union([phoneSchema, z.literal(""), z.null()]).optional(),
    deliveryAddress: z.string().trim().max(300).nullable().optional(),
    supplierId: docIdSchema.nullable().optional(),
    totalAmount: z.number().finite().min(0).max(100_000_000),
    isGroupBuy: z.boolean().optional(),
    societyCode: z.string().trim().max(60).nullable().optional(),
    status: z.enum(["Pending", "Accepted", "Dispatched", "Delivered", "Cancelled"]).optional(),
    paymentStatus: z.enum(["Pending", "Done", "Paid", "Failed"]).optional(),
    isAgriInput: z.boolean().optional(),
    items: z.array(orderItemDataSchema).max(100),
    createdAt: isoDateStringSchema.optional(),
    updatedAt: isoDateStringSchema.optional(),
  })
  .strict();

// Note: `pin` is intentionally omitted so PINs cannot be overwritten via generic DB routes
const userDataSchema = z
  .object({
    id: docIdSchema.optional(),
    uid: docIdSchema.optional(),
    name: z.string().trim().min(1).max(120).optional(),
    phone: z.union([phoneSchema, z.literal("")]).optional(),
    email: z.union([emailSchema, z.literal(""), z.null()]).optional(),
    role: roleSchema.optional(),
    village: z.string().trim().max(120).optional(),
    state: z.string().trim().max(80).optional(),
    district: z.string().trim().max(80).optional(),
    city: z.string().trim().max(80).optional(),
    pincode: z.string().trim().regex(/^\d{0,6}$/).optional(),
    landSize: z.union([z.string().trim().max(20), z.number().finite().min(0).max(100_000)]).optional(),
    avatarUrl: safeImageUrlSchema.nullable().optional(),
    certified: z.boolean().optional(),
    rating: z.number().finite().min(0).max(5).nullable().optional(),
    language: languageSchema.optional(),
    createdAt: isoDateStringSchema.optional(),
    updatedAt: isoDateStringSchema.optional(),
  })
  .strict();

const subscriptionDataSchema = z
  .object({
    id: docIdSchema.optional(),
    uid: docIdSchema.optional(),
    consumerId: docIdSchema.optional(),
    planId: idOrNumSchema.optional(),
    assetId: idOrNumSchema.optional(),
    assetType: z.enum(["Crop", "Cow"]).optional(),
    title: z.string().trim().min(1).max(200),
    price: z.number().finite().min(0).max(10_000_000),
    interval: z.string().trim().max(40).optional(),
    status: z.enum(["Active", "Paused", "Cancelled", "Expired"]).optional(),
    type: z.enum(["Plan", "Sponsorship", "Crop", "Cow"]).optional(),
    nextDelivery: isoDateStringSchema.optional(),
    farmerId: docIdSchema.optional(),
    createdAt: isoDateStringSchema.optional(),
    updatedAt: isoDateStringSchema.optional(),
  })
  .strict();

const transportRequestDataSchema = z
  .object({
    id: docIdSchema.optional(),
    uid: docIdSchema.optional(),
    farmerId: docIdSchema.optional(),
    farmerName: z.string().trim().max(120).optional(),
    farmerPhone: z.union([phoneSchema, z.literal("")]).optional(),
    pickup: z.string().trim().min(1).max(200),
    dropoff: z.string().trim().min(1).max(200),
    vehiclePreference: z.string().trim().min(1).max(80),
    weightTons: z.number().finite().positive().max(1000),
    date: z.string().trim().min(1).max(40),
    status: z.enum(["Open", "Accepted", "In Transit", "Completed", "Cancelled"]).optional(),
    createdAt: isoDateStringSchema.optional(),
    updatedAt: isoDateStringSchema.optional(),
  })
  .strict();

const syncStateDataSchema = z
  .object({
    id: docIdSchema.optional(),
    uid: docIdSchema.optional(),
    value: z.unknown().refine((val) => {
      try {
        return JSON.stringify(val ?? null).length <= 1_000_000;
      } catch {
        return false;
      }
    }, "Sync state value must be valid JSON under 1MB."),
    createdAt: isoDateStringSchema.optional(),
    updatedAt: isoDateStringSchema.optional(),
  })
  .strict();

export const dbSetBodySchema = z.discriminatedUnion("collection", [
  z.object({ collection: z.literal("products"), docId: docIdSchema, data: productDataSchema }).strict(),
  z.object({ collection: z.literal("orders"), docId: docIdSchema, data: orderDataSchema }).strict(),
  z.object({ collection: z.literal("users"), docId: docIdSchema, data: userDataSchema }).strict(),
  z.object({ collection: z.literal("subscriptions"), docId: docIdSchema, data: subscriptionDataSchema }).strict(),
  z.object({ collection: z.literal("transport_requests"), docId: docIdSchema, data: transportRequestDataSchema }).strict(),
  z.object({ collection: z.literal("sync_state"), docId: docIdSchema, data: syncStateDataSchema }).strict(),
]);

export const dbAddBodySchema = z.discriminatedUnion("collection", [
  z.object({ collection: z.literal("products"), data: productDataSchema }).strict(),
  z.object({ collection: z.literal("orders"), data: orderDataSchema }).strict(),
  z.object({ collection: z.literal("users"), data: userDataSchema }).strict(),
  z.object({ collection: z.literal("subscriptions"), data: subscriptionDataSchema }).strict(),
  z.object({ collection: z.literal("transport_requests"), data: transportRequestDataSchema }).strict(),
  z.object({ collection: z.literal("sync_state"), data: syncStateDataSchema }).strict(),
]);

export const dbUpdateBodySchema = z.discriminatedUnion("collection", [
  z.object({ collection: z.literal("products"), docId: docIdSchema, data: productDataSchema.partial().strict() }).strict(),
  z.object({ collection: z.literal("orders"), docId: docIdSchema, data: orderDataSchema.partial().strict() }).strict(),
  z.object({ collection: z.literal("users"), docId: docIdSchema, data: userDataSchema.partial().strict() }).strict(),
  z.object({ collection: z.literal("subscriptions"), docId: docIdSchema, data: subscriptionDataSchema.partial().strict() }).strict(),
  z.object({ collection: z.literal("transport_requests"), docId: docIdSchema, data: transportRequestDataSchema.partial().strict() }).strict(),
  z.object({ collection: z.literal("sync_state"), docId: docIdSchema, data: syncStateDataSchema.partial().strict() }).strict(),
]);
