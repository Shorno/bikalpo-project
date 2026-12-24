import { db } from "@bikalpo-project/db";
import { supplier } from "@bikalpo-project/db/schema";
import { ORPCError } from "@orpc/server";
import { and, desc, eq, gt } from "drizzle-orm";
import { z } from "zod";

import { shopOrWarehousePermissionProcedure } from "../index";

const payablePermission = (action: "view" | "create" | "update") =>
  shopOrWarehousePermissionProcedure("shop_payables", action, "purchase");

import {
  listManualSupplierPayments,
  payManualSupplier,
} from "../services/manual-supplier-pay";
import { shopOrWarehouseOwnerScope } from "../shop-portal-scope";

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
        paymentAccountId: z.number().int().positive().optional(),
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
            paymentAccountId: input.paymentAccountId,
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

  /** Get total outstanding payables across all suppliers */
  getPayableSummary: payablePermission("view")
    .route({
      method: "POST",
      path: "/supplier-payments/summary",
      tags: ["Supplier Payments"],
      summary: "Payable summary",
    })
    .handler(async ({ context }) => {
      const suppliers = await db.query.supplier.findMany({
        where: and(
          eq(
            supplier.addedBy,
            shopOrWarehouseOwnerScope(context.session.user, "purchase").ownerId,
          ),
          eq(supplier.isActive, true),
          gt(supplier.currentPayable, "0"),
        ),
        columns: {
          id: true,
          name: true,
          currentPayable: true,
          creditLimit: true,
        },
        orderBy: [desc(supplier.currentPayable)],
      });

      const totalPayable = suppliers.reduce(
        (sum, s) => sum + parseFloat(s.currentPayable),
        0,
      );

      return {
        suppliers,
        totalPayable: totalPayable.toFixed(2),
        supplierCount: suppliers.length,
      };
    }),
};
