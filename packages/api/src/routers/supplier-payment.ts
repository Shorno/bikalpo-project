import { db } from "@bikalpo-project/db";
import { purchase, supplier } from "@bikalpo-project/db/schema";
import { ORPCError } from "@orpc/server";
import { and, eq, gt, inArray, sql } from "drizzle-orm";
import { z } from "zod";

import { shopOrWarehousePermissionProcedure } from "../index";

const payablePermission = (action: "view" | "create" | "update") =>
  shopOrWarehousePermissionProcedure("shop_payables", action, "purchase");

import {
  listManualSupplierPayments,
  payManualSupplier,
} from "../services/manual-supplier-pay";
import { shopOrWarehouseOwnerScope } from "../shop-portal-scope";
import { manualSupplierCode } from "./helpers/supplier-pages";
import {
  type PayableOrder,
  platformPayables,
} from "./helpers/supplier-payables";

export const supplierPaymentRouter = {
  /** Pay a supplier: the money leaves Cash or Bank and the due goes down. */
  paySupplier: payablePermission("update")
    .route({
      method: "POST",
      path: "/supplier-payments/pay",
      tags: ["Supplier Payments"],
      summary: "Pay supplier",
      description: "Make a payment to a supplier. Reduces outstanding payable.",
    })
    .input(
      z.object({
        supplierId: z.number().int(),
        amount: z.string().min(1),
        paymentMethod: z.enum(["cash", "bank", "mobile_banking"]),
        referenceNo: z.string().max(100).optional().nullable(),
        note: z.string().optional().nullable(),
        /** Pay this purchase only; the oldest bills first when absent. */
        purchaseId: z.number().int().positive().optional(),
      }),
    )
    .handler(async ({ context, input }) => {
      const amount = Number(input.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Amount must be greater than 0",
        });
      }
      const { ownerId, ownerType } = shopOrWarehouseOwnerScope(
        context.session.user,
        "purchase",
      );
      try {
        const paid = await db.transaction((tx) =>
          payManualSupplier(tx, {
            actorId: context.session.user.id,
            amount,
            ownerId,
            ownerType,
            paymentMethod: input.paymentMethod,
            purchaseId: input.purchaseId,
            referenceNo: input.referenceNo,
            supplierId: input.supplierId,
          }),
        );
        return {
          message: `৳${amount.toLocaleString("en-US")} paid to ${paid.supplierName} from ${paid.accountName}`,
          newPayable: paid.newPayable.toFixed(2),
        };
      } catch (error) {
        throw new ORPCError("BAD_REQUEST", {
          message: error instanceof Error ? error.message : "Payment failed",
        });
      }
    }),

  /** Every payment made to a supplier, newest first */
  getSupplierLedger: payablePermission("view")
    .route({
      method: "POST",
      path: "/supplier-payments/ledger",
      tags: ["Supplier Payments"],
      summary: "Supplier payment ledger",
    })
    .input(z.object({ supplierId: z.number().int() }))
    .handler(async ({ context, input }) =>
      listManualSupplierPayments(db, {
        ownerId: shopOrWarehouseOwnerScope(context.session.user, "purchase")
          .ownerId,
        supplierId: input.supplierId,
      }),
    ),

  /**
   * Every supplier money is owed to, the most first: suppliers added by hand,
   * and wholesalers ordered from on the platform.
   */
  getPayableSummary: payablePermission("view")
    .route({
      method: "POST",
      path: "/supplier-payments/summary",
      tags: ["Supplier Payments"],
      summary: "Payable summary",
    })
    .handler(async ({ context }) => {
      const { ownerId } = shopOrWarehouseOwnerScope(
        context.session.user,
        "purchase",
      );
      const platformRows = platformPayables(ownerId);
      const suppliers = await db.query.supplier.findMany({
        where: and(
          eq(supplier.addedBy, ownerId),
          eq(supplier.isActive, true),
          gt(supplier.currentPayable, "0"),
        ),
        columns: {
          id: true,
          name: true,
          currentPayable: true,
        },
      });
      const billDate = sql<
        string | null
      >`MIN(COALESCE(${purchase.purchaseDate}::date, ${purchase.createdAt}::date))::text`;
      const oldestBills = suppliers.length
        ? await db
            .select({ date: billDate, supplierId: purchase.supplierId })
            .from(purchase)
            .where(
              and(
                eq(purchase.warehouseId, ownerId),
                eq(purchase.status, "received"),
                gt(purchase.dueAmount, "0"),
                inArray(
                  purchase.supplierId,
                  suppliers.map((row) => row.id),
                ),
              ),
            )
            .groupBy(purchase.supplierId)
        : [];
      const dueSince = new Map(
        oldestBills.map((row) => [row.supplierId, row.date]),
      );

      const rows = [
        ...suppliers.map((row) => ({
          id: String(row.id),
          kind: "manual" as const,
          code: manualSupplierCode(row.id) as string | null,
          name: row.name,
          currentPayable: Number(row.currentPayable),
          /** The oldest unpaid bill's date; none for a due without a bill. */
          dueSince: dueSince.get(row.id) ?? null,
          orders: [] as PayableOrder[],
        })),
        ...(await platformRows).map(({ due, ...row }) => ({
          ...row,
          kind: "connected" as const,
          currentPayable: due,
        })),
      ].sort(
        (a, b) =>
          b.currentPayable - a.currentPayable || a.name.localeCompare(b.name),
      );

      return {
        suppliers: rows,
        totalPayable: rows
          .reduce((sum, row) => sum + row.currentPayable, 0)
          .toFixed(2),
        supplierCount: rows.length,
      };
    }),
};
