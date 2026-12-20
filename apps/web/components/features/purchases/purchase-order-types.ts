import type { PurchaseOrderStage } from "@/hooks/use-shop-owner-api";

/** The five Purchase Order statuses (client, 2026-12). */
export type PurchaseOrderStatus = PurchaseOrderStage;

export const PURCHASE_ORDER_STATUSES: {
  value: PurchaseOrderStatus;
  label: string;
}[] = [
  { value: "submitted", label: "Submitted" },
  { value: "accepted", label: "Accepted" },
  { value: "invoiced", label: "Invoiced" },
  { value: "delivering", label: "Delivering" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
  { value: "cancel_order", label: "Cancel Order" },
  { value: "rejected", label: "Rejected" },
];
