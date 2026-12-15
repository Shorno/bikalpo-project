import { env } from "@bikalpo-project/env/server";
import { db } from "@bikalpo-project/db";
import { order } from "@bikalpo-project/db/schema";
import { ORPCError } from "@orpc/server";
import { and, eq, type SQL } from "drizzle-orm";
import { z } from "zod";

export const MAX_PURCHASE_ORDER_PROOFS = 5;
export const MAX_PURCHASE_ORDER_NOTE = 1000;

/** Only files this platform uploaded to its own Cloudinary account. */
function isOwnCloudinaryUrl(url: string) {
  return url.startsWith(
    `https://res.cloudinary.com/${env.CLOUDINARY_CLOUD_NAME}/`,
  );
}

export const proofSchema = z.object({
  url: z.string().url().max(500).refine(isOwnCloudinaryUrl, {
    message: "Upload the file through Bikalpo first",
  }),
  name: z.string().trim().min(1).max(200),
  kind: z.enum(["pdf", "image"]),
  size: z.number().int().nonnegative().max(10 * 1024 * 1024),
  uploadedAt: z.string().datetime(),
});

/**
 * The buyer's note and proof documents on a purchase order (client document,
 * 2026-12: "Note" written by the buyer, "Upload Proof" for a PDF or photo).
 * The note is the order's customer note, so the supplier sees the same text.
 */
export const purchaseOrderNotesInput = z.object({
  orderId: z.number().int().positive(),
  note: z.string().trim().max(MAX_PURCHASE_ORDER_NOTE),
  proofs: z.array(proofSchema).max(MAX_PURCHASE_ORDER_PROOFS),
});

export async function savePurchaseOrderNotes(
  buyerScope: SQL,
  input: z.infer<typeof purchaseOrderNotesInput>,
) {
  const [updated] = await db
    .update(order)
    .set({
      customerNote: input.note || null,
      buyerProofs: input.proofs,
      updatedAt: new Date(),
    })
    .where(and(eq(order.id, input.orderId), buyerScope))
    .returning({
      customerNote: order.customerNote,
      buyerProofs: order.buyerProofs,
    });

  if (!updated) {
    throw new ORPCError("NOT_FOUND", {
      message: "Purchase order not found",
    });
  }
  return updated;
}
