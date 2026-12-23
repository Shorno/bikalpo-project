/**
 * The retailer's Purchase Orders use five statuses only (client, 2026-12):
 * Submitted → Accepted → Invoiced → Delivering → Delivered. This maps the
 * order lifecycle onto them. Cancelled and returned orders have no stage and
 * stay out of the Purchase Orders list.
 */

export const PURCHASE_ORDER_STAGES = [
  "submitted",
  "accepted",
  "invoiced",
  "delivering",
  "delivered",
] as const;

export type PurchaseOrderStage = (typeof PURCHASE_ORDER_STAGES)[number];

/**
 * Cancelled orders stay on the Purchase Orders list under their cancel kind
 * (client rules 2026-12-20): "Cancelled" before Accept, "Cancel Order" after
 * Accept or invoice, "Rejected" when the seller rejected the order.
 */
export const PURCHASE_ORDER_CANCEL_STATUSES = [
  "cancelled",
  "cancel_order",
  "rejected",
] as const;

export type PurchaseOrderCancelStatus =
  (typeof PURCHASE_ORDER_CANCEL_STATUSES)[number];

/** What the Purchase Orders list can show and filter by. */
export const PURCHASE_ORDER_LIST_STATUSES = [
  ...PURCHASE_ORDER_STAGES,
  ...PURCHASE_ORDER_CANCEL_STATUSES,
] as const;

export type PurchaseOrderListStatus =
  (typeof PURCHASE_ORDER_LIST_STATUSES)[number];

/** The cancel kind of a cancelled order; older rows read "Cancelled". */
export function purchaseOrderCancelStatus(
  status: string,
  cancelKind: string | null | undefined,
): PurchaseOrderCancelStatus | null {
  if (status !== "cancelled") return null;
  return (PURCHASE_ORDER_CANCEL_STATUSES as readonly string[]).includes(
    cancelKind ?? "",
  )
    ? (cancelKind as PurchaseOrderCancelStatus)
    : "cancelled";
}

/** Order statuses that are not purchase orders any more. */
export const CLOSED_PURCHASE_ORDER_STATUSES = ["cancelled", "returned"] as const;

/** Order statuses per stage, before looking at invoice delivery. */
export const PURCHASE_ORDER_STAGE_STATUSES = {
  submitted: ["pending"],
  accepted: [
    "approved",
    "confirmed",
    "ready_for_dispatch",
    "matching_shop",
    "negotiating",
  ],
  invoiced: ["partially_invoiced", "invoiced"],
  delivering: ["processing"],
  delivered: ["delivered"],
} as const;

/** Invoice delivery states that mean goods are on their way or arrived. */
export const MOVING_INVOICE_DELIVERY_STATUSES = [
  "out_for_delivery",
  "delivered",
] as const;

type Dateish = Date | string | null | undefined;

type StageOrder = {
  status: string;
  createdAt: Dateish;
  confirmedAt?: Dateish;
  modifiedByWarehouseAt?: Dateish;
  modificationAcceptedAt?: Dateish;
  modificationRejectedAt?: Dateish;
  shippedAt?: Dateish;
  processingStartedAt?: Dateish;
  deliveredAt?: Dateish;
  cancelledAt?: Dateish;
  cancelKind?: string | null;
};

type StageInvoice = {
  createdAt: Dateish;
  deliveryStatus: string | null;
  deliveredAt?: Dateish;
};

export function purchaseOrderStage(
  status: string,
  invoices: Pick<StageInvoice, "deliveryStatus">[] = [],
): PurchaseOrderStage | null {
  if ((CLOSED_PURCHASE_ORDER_STATUSES as readonly string[]).includes(status)) {
    return null;
  }
  if (status === "delivered") return "delivered";
  if (status === "processing") return "delivering";
  if (
    (PURCHASE_ORDER_STAGE_STATUSES.invoiced as readonly string[]).includes(
      status,
    )
  ) {
    const moving = invoices.some((invoice) =>
      (MOVING_INVOICE_DELIVERY_STATUSES as readonly string[]).includes(
        invoice.deliveryStatus ?? "",
      ),
    );
    return moving ? "delivering" : "invoiced";
  }
  if (status === "pending") return "submitted";
  return "accepted";
}

/**
 * Some of the accepted quantity is invoiced and the rest is still to come
 * (client 2026-12-14): the Invoiced step and badge read "Invoiced (Partial)".
 */
export function isPurchaseOrderPartiallyInvoiced(status: string) {
  return status === "partially_invoiced";
}

/** The wholesaler changed quantities or prices when accepting. */
export function isPurchaseOrderEdited(order: StageOrder) {
  return !!order.modifiedByWarehouseAt && !order.modificationRejectedAt;
}

/** The wholesaler's edit waits for the retailer to accept or reject it. */
export function purchaseOrderAwaitsEditApproval(order: StageOrder) {
  return (
    !!order.modifiedByWarehouseAt &&
    !order.modificationAcceptedAt &&
    !order.modificationRejectedAt &&
    order.status === "pending"
  );
}

function toDate(value: Dateish) {
  return value ? new Date(value) : null;
}

function earliest(values: Dateish[]) {
  const dates = values
    .map(toDate)
    .filter((date): date is Date => !!date)
    .sort((a, b) => a.getTime() - b.getTime());
  return dates[0] ?? null;
}

function latest(values: Dateish[]) {
  const dates = values
    .map(toDate)
    .filter((date): date is Date => !!date)
    .sort((a, b) => b.getTime() - a.getTime());
  return dates[0] ?? null;
}

export type PurchaseOrderTrackingStep = {
  key: PurchaseOrderListStatus;
  label: string;
  completed: boolean;
  date: Date | null;
  tone?: "warning" | "danger";
};

/**
 * Order Tracking: the five stages with the time each was reached. An edited
 * acceptance reads "Accepted (Edited)"; an order with accepted quantity still
 * to invoice reads "Invoiced (Partial)". Delivered has no partial state
 * (client 2026-12-14): the buyer counts what arrived.
 */
export function purchaseOrderTracking(
  order: StageOrder,
  invoices: StageInvoice[] = [],
): PurchaseOrderTrackingStep[] {
  let steps: PurchaseOrderTrackingStep[];
  const stage = purchaseOrderStage(order.status, invoices);
  const reached = stage ? PURCHASE_ORDER_STAGES.indexOf(stage) : -1;
  const edited = isPurchaseOrderEdited(order);
  const awaitingApproval = purchaseOrderAwaitsEditApproval(order);
  const deliveredInvoices = invoices.filter(
    (invoice) => invoice.deliveryStatus === "delivered",
  );
  const partlyInvoiced = isPurchaseOrderPartiallyInvoiced(order.status);

  steps = [
    {
      key: "submitted",
      label: "Submitted",
      completed: true,
      date: toDate(order.createdAt),
    },
    {
      key: "accepted",
      label: awaitingApproval
        ? "Accepted (Edited) · your approval"
        : edited
          ? "Accepted (Edited)"
          : "Accepted",
      completed: reached >= 1,
      date:
        toDate(order.modificationAcceptedAt) ??
        toDate(order.confirmedAt) ??
        toDate(order.modifiedByWarehouseAt),
      ...(edited ? { tone: "warning" as const } : {}),
    },
    {
      key: "invoiced",
      label: partlyInvoiced ? "Invoiced (Partial)" : "Invoiced",
      completed: reached >= 2,
      date: earliest(invoices.map((invoice) => invoice.createdAt)),
      ...(partlyInvoiced ? { tone: "warning" as const } : {}),
    },
    {
      key: "delivering",
      label: "Delivering",
      completed: reached >= 3,
      date:
        toDate(order.shippedAt) ??
        toDate(order.processingStartedAt) ??
        earliest(deliveredInvoices.map((invoice) => invoice.deliveredAt)),
    },
    {
      key: "delivered",
      label: "Delivered",
      completed: reached >= 4,
      // No time while another invoice is still to be delivered.
      date:
        reached >= 4
          ? (toDate(order.deliveredAt) ??
            latest(deliveredInvoices.map((invoice) => invoice.deliveredAt)))
          : null,
    },
  ];
  steps = withCancelStep(order, invoices, steps);
  return steps;
}

/**
 * A cancelled order's tracking (client rules 2026-12-20): the steps it
 * reached, then a red "Cancelled", "Cancel Order" or "Rejected" step.
 */
function withCancelStep(
  order: StageOrder,
  invoices: StageInvoice[],
  steps: PurchaseOrderTrackingStep[],
): PurchaseOrderTrackingStep[] {
  const cancel = purchaseOrderCancelStatus(order.status, order.cancelKind);
  if (!cancel) return steps;
  const accepted =
    cancel === "cancel_order" || !!order.confirmedAt || invoices.length > 0;
  const reached = steps
    .filter(
      (step) =>
        step.key === "submitted" ||
        (step.key === "accepted" && accepted) ||
        (step.key === "invoiced" && invoices.length > 0),
    )
    .map((step) => ({ ...step, completed: true }));
  const label =
    cancel === "cancel_order"
      ? "Cancel Order"
      : cancel === "rejected"
        ? "Rejected"
        : "Cancelled";
  return [
    ...reached,
    {
      key: cancel,
      label,
      completed: true,
      date: toDate(order.cancelledAt),
      tone: "danger",
    },
  ];
}
