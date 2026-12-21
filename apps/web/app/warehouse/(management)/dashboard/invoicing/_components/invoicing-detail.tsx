"use client";

import {
  computeOrderCharges,
  type OrderChargeEntries,
} from "@bikalpo-project/api/lib/order-charges";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FileText,
  FileUp,
  ImageIcon,
  Loader2,
  Package,
  Save,
  X,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { InvoicePreviewDialog } from "@/components/features/invoices/invoice-preview-dialog";
import { OrderFlowStepper } from "@/components/features/orders/order-flow-stepper";
import {
  Amount,
  Panel,
} from "@/components/features/purchases/purchase-order-detail-view";
import type { PurchaseOrderProof } from "@/components/features/purchases/purchase-order-notes";
import { PurchaseOrderStatusBadge } from "@/components/features/purchases/purchase-order-status";
import { BackLink } from "@/components/navigation/back-link";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useIsMobile } from "@/hooks/use-mobile";
import { fileToDataUrl } from "@/lib/cloudinary";
import { cn } from "@/lib/utils";
import { client, orpc } from "@/utils/orpc";
import { ORDER_TYPE_LABELS } from "../../order-management/_components/order-columns";
import { OrderChargesEditor } from "../../order-management/[id]/_components/order-charges-editor";

const LIST_HREF = "/warehouse/dashboard/invoicing";
const formatMoney = (value: number) =>
  `৳${(Number.isFinite(value) ? value : 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const MAX_PROOFS = 5;
const MAX_BYTES = 10 * 1024 * 1024;

/** Self Pickup · Internal Delivery · 3rd Party Delivery (client mockup). */
type DeliveryOption = "self_pickup" | "internal_delivery" | "third_party";
type Detail = Awaited<ReturnType<typeof orpc.warehouse.getOrderDetail.call>>;
type Item = Detail["order"]["items"][number];
type Invoicing = NonNullable<Detail["invoicing"]>;
type OpenInvoice = Invoicing["invoices"][number];

type Draft = {
  typed: Record<number, number>;
  mode: DeliveryOption;
  note: string;
  proofs: PurchaseOrderProof[];
  savedAt: string;
};

const PAYMENT_METHODS: Record<string, string> = {
  cash_on_delivery: "Cash",
  bkash: "bKash",
  nagad: "Nagad",
  bank_transfer: "Bank Transfer",
  card: "Card",
};

const draftKey = (orderId: number) => `bikalpo:invoicing-draft:${orderId}`;

const toNumber = (value: unknown) => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

/** "11:30 PM, 25-Jul-2026", as in the client's layout. */
function formatInvoiceDate(value: string | Date | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  const time = date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
  const day = String(date.getDate()).padStart(2, "0");
  const month = date.toLocaleString("en-US", { month: "short" });
  return `${time}, ${day}-${month}-${date.getFullYear()}`;
}

/**
 * The next invoice's charges, worked out as the server's
 * calculateDispatchInvoiceSnapshot will save them: discount and VAT in
 * proportion to the order (the rest of them on the last invoice), delivery
 * and other charge whole on the first invoice, no delivery on a self pickup.
 */
function previewCharges(input: {
  charges: Invoicing["charges"];
  subtotal: number;
  fullyInvoiced: boolean;
  hasExistingInvoices: boolean;
  selfPickup: boolean;
}) {
  const { charges } = input;
  if (input.subtotal <= 0) {
    return {
      discount: 0,
      vat: 0,
      delivery: 0,
      other: 0,
      grandTotal: 0,
      paid: 0,
    };
  }
  const share = (total: number, allocated: number) => {
    const left = Math.max(0, total - allocated);
    if (input.fullyInvoiced) return left;
    if (charges.approvedSubtotal <= 0) return 0;
    return Math.min(
      left,
      Math.round((total * input.subtotal * 100) / charges.approvedSubtotal) /
        100,
    );
  };
  const discount = share(charges.discount, charges.allocatedDiscount);
  const vat = share(charges.taxAmount, charges.allocatedTaxAmount);
  const delivery =
    input.selfPickup || input.hasExistingInvoices
      ? 0
      : charges.deliveryFee + charges.shippingFee;
  const other = input.hasExistingInvoices ? 0 : charges.otherCharge;
  const grandTotal = Math.max(
    0,
    input.subtotal - discount + vat + delivery + other,
  );
  const paid = Math.min(
    grandTotal,
    Math.max(0, charges.paidAmount - charges.allocatedPaidAmount),
  );
  return { discount, vat, delivery, other, grandTotal, paid };
}

/**
 * One order's invoicing, laid out as the client's mockup (2026-12-15):
 * Info, the delivery mode, Item Dispatch Control (Ordered · Invoice with the
 * stock faded in the box · Remaining), the invoice's charges, Note / Upload
 * Proof beside the Payment Summary, the order flow, then Cancel · Save Draft
 * · Generate. Remaining drops as you type, so a part can be invoiced now and
 * the rest later.
 */
export function InvoicingDetail({ orderId }: { orderId: number }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const isMobile = useIsMobile();
  const [typed, setTyped] = useState<Record<number, number>>({});
  const [mode, setMode] = useState<DeliveryOption>("self_pickup");
  const [chargeEntries, setChargeEntries] = useState<OrderChargeEntries | null>(
    null,
  );
  const [note, setNote] = useState("");
  const [proofs, setProofs] = useState<PurchaseOrderProof[]>([]);
  const [uploading, setUploading] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  // One pickup code box per invoice waiting for pickup.
  const [otps, setOtps] = useState<Record<number, string>>({});
  const [viewInvoiceId, setViewInvoiceId] = useState<number | null>(null);
  const [created, setCreated] = useState<{
    id: number;
    number: string;
    mode: string;
  } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const draftLoaded = useRef(false);

  const detail = useQuery({
    queryKey: ["warehouse", "order-management-detail", orderId],
    queryFn: () => orpc.warehouse.getOrderDetail.call({ orderId }),
    enabled: Number.isFinite(orderId),
  });

  // A saved draft comes back once the order has loaded, capped at what is
  // still left to invoice.
  useEffect(() => {
    const invoicing = detail.data?.invoicing;
    if (draftLoaded.current || !invoicing) return;
    draftLoaded.current = true;
    try {
      const raw = window.localStorage.getItem(draftKey(orderId));
      if (!raw) return;
      const draft = JSON.parse(raw) as Draft;
      const left = new Map(
        invoicing.lines.map((line) => [line.orderItemId, line.remainingQty]),
      );
      setTyped(
        Object.fromEntries(
          Object.entries(draft.typed ?? {})
            .map(([id, qty]) => [
              Number(id),
              Math.min(left.get(Number(id)) ?? 0, Number(qty) || 0),
            ])
            .filter(([, qty]) => qty > 0),
        ),
      );
      if (draft.mode && draft.mode !== "third_party") setMode(draft.mode);
      setNote(draft.note ?? "");
      setProofs(Array.isArray(draft.proofs) ? draft.proofs : []);
      setDraftSavedAt(draft.savedAt ?? null);
    } catch {
      window.localStorage.removeItem(draftKey(orderId));
    }
  }, [detail.data, orderId]);

  const refresh = () => {
    queryClient.invalidateQueries({
      queryKey: ["warehouse", "order-management-detail", orderId],
    });
    queryClient.invalidateQueries({
      queryKey: ["warehouse", "dispatch-dashboard"],
    });
    queryClient.invalidateQueries({
      queryKey: ["warehouse", "order-management"],
    });
  };

  const generate = useMutation({
    mutationFn: (
      input: Parameters<typeof orpc.warehouse.confirmDispatch.call>[0],
    ) => orpc.warehouse.confirmDispatch.call(input),
    onSuccess: (result, input) => {
      toast.success(result.message || "Invoice generated");
      if (input.mode === "create") {
        window.localStorage.removeItem(draftKey(orderId));
        setDraftSavedAt(null);
        setTyped({});
        setNote("");
        setProofs([]);
        setChargeEntries(null);
        setCreated({
          id: result.invoiceId,
          number: result.invoiceNumber,
          mode: result.fulfillmentMode,
        });
      }
      refresh();
    },
    onError: (error) =>
      toast.error(error.message || "Could not generate the invoice"),
  });

  const verifyPickup = useMutation({
    mutationFn: (input: { invoiceId: number; otp: string }) =>
      orpc.warehouse.verifySelfPickupOtp.call(input),
    onSuccess: (result, input) => {
      toast.success(result.message || "Self pickup completed");
      setOtps((current) => ({ ...current, [input.invoiceId]: "" }));
      refresh();
    },
    onError: (error) => toast.error(error.message || "Invalid pickup code"),
  });

  const [confirmComplete, setConfirmComplete] = useState<OpenInvoice | null>(
    null,
  );
  const [cancelTarget, setCancelTarget] = useState<OpenInvoice | null>(null);
  // Client rules case 4: cancel only this invoice, or the whole order.
  const [cancelWhole, setCancelWhole] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const completeInvoice = useMutation({
    mutationFn: (invoiceId: number) =>
      orpc.warehouse.completeInvoice.call({ invoiceId }),
    onSuccess: (result) => {
      toast.success(result.message);
      setConfirmComplete(null);
      refresh();
    },
    onError: (error) =>
      toast.error(error.message || "Could not complete the invoice"),
  });
  const cancelInvoice = useMutation({
    mutationFn: (input: { invoiceId: number; reason: string }) =>
      orpc.warehouse.cancelInvoice.call(input),
    onSuccess: (result) => {
      toast.success(result.message);
      setCancelTarget(null);
      refresh();
    },
    onError: (error) =>
      toast.error(error.message || "Could not cancel the invoice"),
  });
  const cancelOrder = useMutation({
    mutationFn: (input: { orderId: number; reason: string }) =>
      orpc.warehouse.cancelOrderFromInvoice.call(input),
    onSuccess: (result) => {
      toast.success(result.message);
      setCancelTarget(null);
      setCreated(null);
      refresh();
    },
    onError: (error) =>
      toast.error(error.message || "Could not cancel the order"),
  });

  if (detail.isLoading) {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }

  const data = detail.data;
  if (detail.isError || !data) {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-sm flex-col items-center justify-center text-center">
        <Package className="mb-3 size-10 text-muted-foreground/40" />
        <h1 className="text-base font-semibold">Order not found</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          This order does not exist or is not on your account.
        </p>
        <Button asChild variant="outline" size="sm" className="mt-4">
          <Link href={LIST_HREF}>Back to Invoicing</Link>
        </Button>
      </div>
    );
  }

  const { order, invoicing, sourceEstimate, purchase } = data;
  const lineOf = new Map(
    (invoicing?.lines ?? []).map((line) => [line.orderItemId, line]),
  );
  const rateOf = (item: Item) =>
    toNumber(item.modifiedUnitPrice ?? item.unitPrice);
  const remainingOf = (item: Item) => lineOf.get(item.id)?.remainingQty ?? 0;
  const orderedOf = (item: Item) =>
    lineOf.get(item.id)?.approvedQty ?? item.approvedQty;
  // Lines the seller accepted none of don't take part in invoicing.
  const lines = order.items.filter((item) => orderedOf(item) > 0);

  const invoices = invoicing?.invoices ?? [];
  // Invoices still out: neither delivered nor returned (client 2026-12-18).
  const openInvoices = invoices.filter(
    (invoice) =>
      !["delivered", "returned"].includes(invoice.deliveryStatus ?? ""),
  );
  const unconfiguredInvoice = [...invoices]
    .reverse()
    .find((invoice) => invoice.needsFulfillmentConfig);
  const totalRemaining = lines.reduce(
    (sum, item) => sum + remainingOf(item),
    0,
  );
  // Another invoice can be made while earlier ones are still out for
  // delivery or waiting for pickup (client 2026-12-18).
  const canInvoice = !!invoicing?.eligible && totalRemaining > 0;
  const busy =
    generate.isPending ||
    verifyPickup.isPending ||
    completeInvoice.isPending ||
    cancelInvoice.isPending ||
    cancelOrder.isPending ||
    uploading;

  // A blank box invoices what is left on that line; 0 skips the product
  // (client 2026-12-20, item 2). Accepted units are already reserved, so
  // free stock doesn't limit it.
  const blankQtyOf = (item: Item) => Math.max(0, remainingOf(item));
  const qtyOf = (item: Item) => typed[item.id] ?? blankQtyOf(item);
  const itemById = new Map(lines.map((item) => [item.id, item]));
  const typedLines = lines
    .map((item) => ({ orderItemId: item.id, quantity: qtyOf(item) }))
    .filter((line) => line.quantity > 0);
  const subtotal = lines.reduce(
    (sum, item) => sum + qtyOf(item) * rateOf(item),
    0,
  );
  const fullyInvoiced = (invoicing?.lines ?? []).every((line) => {
    const item = itemById.get(line.orderItemId);
    return line.remainingQty - (item ? qtyOf(item) : 0) <= 0;
  });
  const charges = invoicing
    ? previewCharges({
        charges: invoicing.charges,
        subtotal,
        fullyInvoiced,
        hasExistingInvoices: invoices.length > 0,
        selfPickup: mode === "self_pickup",
      })
    : null;
  const rates = invoicing?.charges.rates ?? null;
  // Editable like order accept (client 2026-12-18). Until the seller touches
  // a charge the invoice takes its share of the order's charges; the editor
  // then starts from that share.
  const shareEntries: OrderChargeEntries | null = charges
    ? {
        discount:
          rates?.discount != null && rates.discount > 0
            ? { mode: "percent", value: rates.discount }
            : { mode: "amount", value: charges.discount },
        vat:
          rates?.vat != null && rates.vat > 0
            ? { mode: "percent", value: rates.vat }
            : { mode: "amount", value: charges.vat },
        delivery: { mode: "amount", value: charges.delivery },
        other: { mode: "amount", value: charges.other },
      }
    : null;
  const entries = chargeEntries ?? shareEntries;
  const typedCharges =
    chargeEntries && charges
      ? computeOrderCharges(subtotal, chargeEntries)
      : null;
  const shown = charges
    ? typedCharges
      ? {
          discount: typedCharges.discount,
          vat: typedCharges.vat,
          delivery: typedCharges.delivery,
          other: typedCharges.other,
          grandTotal: typedCharges.total,
          paid: Math.min(
            typedCharges.total,
            Math.max(
              0,
              (invoicing?.charges.paidAmount ?? 0) -
                (invoicing?.charges.allocatedPaidAmount ?? 0),
            ),
          ),
        }
      : charges
    : null;

  const unitOf = (item: Item) =>
    item.quantityUnit ? ` ${item.quantityUnit}` : "";
  const latestInvoice = invoices.at(-1);
  const customerCode = invoicing?.customerCode;
  const sourceLabel = ORDER_TYPE_LABELS[order.type ?? "direct"] ?? "Direct";
  const area =
    [order.shippingArea, order.shippingCity]
      .filter((part) => part && part !== "N/A")
      .join(", ") || "—";
  const payment = purchase.payment;
  const paymentState =
    order.status === "cancelled"
      ? "Cancelled"
      : payment.total > 0 && payment.due <= 0
        ? "Paid"
        : payment.paid > 0
          ? "Partial"
          : "Unpaid";

  const setTypedQty = (item: Item, raw: string) => {
    setTyped((current) => {
      const next = { ...current };
      if (raw === "") delete next[item.id];
      else
        next[item.id] = Math.min(
          remainingOf(item),
          Math.max(0, Math.floor(Number(raw) || 0)),
        );
      return next;
    });
  };
  const fillRemaining = () =>
    setTyped(
      Object.fromEntries(
        lines
          .filter((item) => remainingOf(item) > 0)
          .map((item) => [item.id, remainingOf(item)]),
      ),
    );

  const saveDraft = () => {
    const savedAt = new Date().toISOString();
    const draft: Draft = { typed, mode, note, proofs, savedAt };
    window.localStorage.setItem(draftKey(orderId), JSON.stringify(draft));
    setDraftSavedAt(savedAt);
    toast.success("Draft saved on this device");
  };

  const submit = () => {
    if (typedLines.length === 0) {
      toast.error("Nothing to invoice: every product is set to 0");
      return;
    }
    if (mode === "third_party") {
      toast.error("3rd party delivery is coming soon");
      return;
    }
    generate.mutate({
      mode: "create",
      orderId: order.id,
      strategy: "partial",
      items: typedLines,
      fulfillmentMode: mode,
      note: note.trim() || undefined,
      proofs: proofs.length > 0 ? proofs : undefined,
      charges: chargeEntries ?? undefined,
    });
  };

  const upload = async (file?: File) => {
    if (!file) return;
    if (file.size > MAX_BYTES) {
      toast.error("The file must be 10 MB or smaller");
      return;
    }
    setUploading(true);
    try {
      const result = await client.cloudinary.uploadDocument({
        file: await fileToDataUrl(file),
        folder: "invoice-proofs",
      });
      if (!result.success || !result.kind) throw new Error(result.error);
      const kind = result.kind;
      setProofs((current) => [
        ...current,
        {
          url: result.url,
          name: file.name,
          kind,
          size: result.size,
          uploadedAt: new Date().toISOString(),
        },
      ]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  /** The Invoice box: what a blank box will invoice, as faded text. */
  const invoiceInput = (item: Item) => {
    const remaining = remainingOf(item);
    const stock = toNumber(item.stock?.availableQty);
    return (
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={remaining}
        value={typed[item.id] ?? ""}
        placeholder={blankQtyOf(item).toLocaleString("en-IN")}
        disabled={busy || !canInvoice || remaining <= 0}
        aria-label={`Quantity of ${item.productName} to invoice, ${stock} in stock`}
        title={`${stock} in stock, ${remaining} left to invoice`}
        onChange={(event) => setTypedQty(item, event.target.value)}
        className={cn(
          "h-8 rounded-md border bg-background px-2 text-right text-sm tabular-nums outline-none transition-colors [appearance:textfield] focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:bg-muted [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
          "placeholder:text-muted-foreground/70",
          isMobile ? "w-16" : "w-20",
        )}
      />
    );
  };

  const productName = (item: Item) => (
    <>
      {item.productName}
      {item.saleType ? (
        <span className="text-muted-foreground"> - {item.saleType}</span>
      ) : null}
      {item.variantSize ? (
        <span className="block text-xs font-normal text-muted-foreground">
          {item.variantSize}
        </span>
      ) : null}
    </>
  );

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <header className="grid grid-cols-[auto_1fr_auto] items-center gap-2">
        <Button asChild variant="outline" size="sm">
          <BackLink href={LIST_HREF}>
            <ArrowLeft className="size-4" />
            Back
          </BackLink>
        </Button>
        <h1 className="truncate text-center text-base font-semibold sm:text-lg">
          ORDER #{order.orderNumber}
        </h1>
        <Button
          asChild
          variant="ghost"
          size="icon"
          className="size-8"
          aria-label="Close"
        >
          <Link href={LIST_HREF}>
            <X className="size-4" />
          </Link>
        </Button>
      </header>

      <Panel title="Info">
        {/* Left column: ID, Invoice Date, Source / Ref, Status. Right:
            Customer, Mobile, Area, Payment / Ref (client layout). On phones
            one column in the layout's reading order. */}
        <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-flow-row-dense sm:grid-cols-2">
          <InfoRow side="left" label="ID" mono>
            <Link
              href={`/warehouse/dashboard/order-management/${order.id}`}
              className="text-primary underline-offset-4 hover:underline"
            >
              {order.orderNumber}
            </Link>
          </InfoRow>
          <InfoRow side="right" label="Customer">
            {order.customerName || "—"}
            {customerCode ? (
              <span className="text-muted-foreground"> ({customerCode})</span>
            ) : null}
          </InfoRow>
          <InfoRow side="right" label="Mobile" mono>
            {order.customerPhone || "—"}
          </InfoRow>
          <InfoRow side="left" label="Invoice Date">
            {formatInvoiceDate(
              canInvoice ? new Date() : latestInvoice?.createdAt,
            )}
          </InfoRow>
          <InfoRow side="left" label="Source / Ref">
            {sourceEstimate ? (
              <>
                <Link
                  href={`/warehouse/dashboard/estimates/${sourceEstimate.id}`}
                  className="tabular-nums text-primary underline-offset-4 hover:underline"
                >
                  {sourceEstimate.estimateNumber}
                </Link>
                <span className="text-muted-foreground">({sourceLabel})</span>
              </>
            ) : (
              sourceLabel
            )}
          </InfoRow>
          <InfoRow side="right" label="Area">
            {area}
          </InfoRow>
          <InfoRow side="right" label="Payment / Ref">
            {PAYMENT_METHODS[order.paymentMethod ?? ""] ?? "Cash"}
            <span className="text-muted-foreground"> / {paymentState}</span>
          </InfoRow>
          <InfoRow side="left" label="Status">
            {purchase.stage ? (
              <PurchaseOrderStatusBadge
                status={purchase.stage}
                edited={purchase.edited}
                partial={purchase.partial}
              />
            ) : (
              <span className="capitalize">{order.status}</span>
            )}
          </InfoRow>
        </dl>
      </Panel>

      {created ? (
        <section className="flex flex-wrap items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
          <span className="min-w-0 flex-1">
            Invoice {created.number} generated
            {created.mode === "internal_delivery"
              ? " and sent to the internal delivery queue."
              : created.mode === "self_pickup"
                ? ". Complete the pickup below with the customer's code."
                : "."}
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setViewInvoiceId(created.id)}
          >
            View Invoice
          </Button>
        </section>
      ) : null}

      {unconfiguredInvoice ? (
        <Panel title="Delivery Mode">
          <p className="mb-3 text-sm text-muted-foreground">
            Choose how {unconfiguredInvoice.invoiceNumber} reaches the customer.
          </p>
          <DeliveryModeBar value={mode} onChange={setMode} disabled={busy} />
          <div className="mt-3 flex justify-end">
            <Button
              disabled={busy || mode === "third_party"}
              onClick={() =>
                generate.mutate({
                  mode: "configure",
                  invoiceId: unconfiguredInvoice.id,
                  fulfillmentMode:
                    mode === "self_pickup"
                      ? "self_pickup"
                      : "internal_delivery",
                })
              }
            >
              {generate.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : null}
              Save Delivery Mode
            </Button>
          </div>
        </Panel>
      ) : null}

      {canInvoice ? (
        // Titled, and on one line on a phone (client 2026-12-18).
        <Panel title="Delivery Mode">
          <DeliveryModeBar value={mode} onChange={setMode} disabled={busy} />
        </Panel>
      ) : null}

      <Panel title="Item Dispatch Control" flush>
        {canInvoice ? (
          <div className="flex justify-end border-b px-4 py-2">
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={fillRemaining}
            >
              Invoice all remaining
            </Button>
          </div>
        ) : null}
        {isMobile ? (
          // Phone, per the client's mobile document (2026-12-18): Product |
          // Ordered | Invoice, with the Product ID under the name and
          // "Remaining - N" under the quantities.
          <Table className="table-fixed">
            <colgroup>
              <col className="w-[50%]" />
              <col className="w-[26%]" />
              <col className="w-[24%]" />
            </colgroup>
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead>Product</TableHead>
                <TableHead className="text-right">Ordered</TableHead>
                <TableHead className="text-right">Invoice</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lines.map((item) => {
                const left = remainingOf(item) - qtyOf(item);
                return (
                  <TableRow key={item.id}>
                    <TableCell className="whitespace-normal align-top">
                      <span className="block font-medium">
                        {item.productName}
                        {item.saleType ? ` - ${item.saleType}` : ""}
                      </span>
                      <span className="block text-xs tabular-nums text-muted-foreground">
                        {item.productCode ?? "—"}
                      </span>
                    </TableCell>
                    <TableCell
                      colSpan={2}
                      className="whitespace-normal align-top"
                    >
                      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                        <span className="whitespace-nowrap text-right tabular-nums">
                          {orderedOf(item)}
                          {unitOf(item)}
                        </span>
                        <span className="flex justify-end">
                          {invoiceInput(item)}
                        </span>
                      </div>
                      <span
                        className={cn(
                          "mt-1 block whitespace-nowrap text-right text-xs tabular-nums",
                          left > 0 ? "text-amber-700" : "text-muted-foreground",
                        )}
                      >
                        Remaining - {left}
                      </span>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead>Product ID</TableHead>
                <TableHead>Product</TableHead>
                <TableHead className="text-right">Ordered</TableHead>
                <TableHead className="text-right">Invoice</TableHead>
                <TableHead className="text-right">Remaining</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lines.map((item) => {
                const left = remainingOf(item) - qtyOf(item);
                return (
                  <TableRow key={item.id}>
                    <TableCell className="align-top tabular-nums text-muted-foreground">
                      {item.productCode ?? "—"}
                    </TableCell>
                    <TableCell className="align-top font-medium">
                      {productName(item)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right align-top tabular-nums">
                      {orderedOf(item)}
                      {unitOf(item)}
                    </TableCell>
                    <TableCell className="text-right align-top">
                      {invoiceInput(item)}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "text-right align-top font-semibold tabular-nums",
                        left > 0 ? "text-amber-700" : "text-muted-foreground",
                      )}
                    >
                      {left}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
        {shown && entries && canInvoice ? (
          <dl className="space-y-1.5 border-t px-4 py-3 text-sm md:ml-auto md:w-[26rem]">
            <Amount label="Subtotal" value={subtotal} />
            <OrderChargesEditor
              entries={entries}
              amounts={{
                subtotal,
                discount: shown.discount,
                vat: shown.vat,
                delivery: shown.delivery,
                other: shown.other,
                total: shown.grandTotal,
                rates: {},
              }}
              disabled={busy}
              onChange={setChargeEntries}
            />
            <Amount label="Grand Total" value={shown.grandTotal} total />
            {chargeEntries ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => setChargeEntries(null)}
                className="ml-auto block text-xs text-muted-foreground underline-offset-2 hover:underline"
              >
                Use the order's charges
              </button>
            ) : null}
          </dl>
        ) : null}
      </Panel>

      {!invoicing ? (
        <Notice tone="amber">
          This order's invoices don't match its lines, so it can't be invoiced
          here. Check it in Order Management.
        </Notice>
      ) : order.status === "cancelled" ? (
        <Notice tone="amber">This order is cancelled.</Notice>
      ) : totalRemaining === 0 && invoices.length > 0 ? (
        <Notice tone="emerald">Every ordered quantity is invoiced.</Notice>
      ) : !invoicing.eligible ? (
        <Notice tone="amber">
          This order can't be invoiced yet. Accept it in Order Management first
          {order.requiresBuyerAcceptance
            ? ", and wait for the customer to accept the changed quantities"
            : ""}
          .
        </Notice>
      ) : null}

      {canInvoice && shown ? (
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_20rem]">
          <Panel title="Note">
            <div className="space-y-4 text-sm">
              <Textarea
                value={note}
                maxLength={1000}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Write complete reason…"
                aria-label="Note"
                className="min-h-20 resize-y"
              />
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">
                  Upload Proof:
                </p>
                {proofs.length > 0 ? (
                  <ul className="divide-y rounded-md border">
                    {proofs.map((proof) => (
                      <li
                        key={proof.url}
                        className="flex items-center gap-2 px-3 py-2"
                      >
                        {proof.kind === "pdf" ? (
                          <FileText className="size-4 shrink-0 text-red-600" />
                        ) : (
                          <ImageIcon className="size-4 shrink-0 text-sky-600" />
                        )}
                        <a
                          href={proof.url}
                          target="_blank"
                          rel="noreferrer"
                          className="min-w-0 flex-1 truncate font-medium hover:underline"
                        >
                          {proof.name}
                        </a>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-7 shrink-0"
                          disabled={busy}
                          aria-label={`Remove ${proof.name}`}
                          onClick={() =>
                            setProofs((current) =>
                              current.filter((row) => row.url !== proof.url),
                            )
                          }
                        >
                          <X className="size-3.5" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {proofs.length < MAX_PROOFS ? (
                  <>
                    <input
                      ref={fileInput}
                      type="file"
                      accept="application/pdf,image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(event) => void upload(event.target.files?.[0])}
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => fileInput.current?.click()}
                      className="flex w-full flex-col items-center justify-center rounded-md border border-dashed px-3 py-4 text-center transition-colors hover:bg-muted/40 disabled:opacity-60"
                    >
                      {uploading ? (
                        <Loader2 className="mb-1 size-5 animate-spin text-muted-foreground" />
                      ) : (
                        <FileUp className="mb-1 size-5 text-muted-foreground" />
                      )}
                      <span className="font-medium">Upload Photo / File</span>
                      <span className="text-xs text-muted-foreground">
                        PDF, JPG, PNG or WebP, up to 10 MB
                      </span>
                    </button>
                  </>
                ) : null}
              </div>
            </div>
          </Panel>
          <Panel title="Payment Summary">
            <dl className="space-y-1 text-sm">
              <Amount label="Grand Total" value={shown.grandTotal} />
              <Amount label="Paid Amount" value={shown.paid} />
              <Amount
                label="Balance Amount"
                value={Math.max(0, shown.grandTotal - shown.paid)}
                total
              />
            </dl>
          </Panel>
        </div>
      ) : null}

      <Panel title="Order Flow Tracker">
        <OrderFlowStepper
          variant="inline"
          steps={purchase.tracking}
          showTime
          splitOnMobile
        />
        {openInvoices.length > 0 ? (
          // Each invoice still out, with Order Complete and Order Cancel, under
          // Order Tracking: the owner needs no rider (client 2026-12-18).
          <ul className="mt-4 divide-y rounded-lg border">
            {openInvoices.map((openInvoice) => {
              const pickup = openInvoice.fulfillmentMode === "self_pickup";
              const otp = otps[openInvoice.id] ?? "";
              const completing =
                (verifyPickup.isPending &&
                  verifyPickup.variables?.invoiceId === openInvoice.id) ||
                (completeInvoice.isPending &&
                  completeInvoice.variables === openInvoice.id);
              return (
                <li
                  key={openInvoice.id}
                  className="flex flex-col gap-3 px-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 text-sm">
                    <button
                      type="button"
                      onClick={() => setViewInvoiceId(openInvoice.id)}
                      className="font-medium tabular-nums hover:underline"
                    >
                      {openInvoice.invoiceNumber}
                    </button>
                    <span className="block text-xs text-muted-foreground">
                      {pickup
                        ? "Self Pickup: ask the customer for the pickup code"
                        : openInvoice.fulfillmentMode
                          ? "Internal Delivery"
                          : "No delivery mode yet"}
                      {" · "}
                      {formatMoney(Number(openInvoice.grandTotal))}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {pickup ? (
                      <input
                        inputMode="numeric"
                        maxLength={4}
                        value={otp}
                        onChange={(event) =>
                          setOtps((current) => ({
                            ...current,
                            [openInvoice.id]: event.target.value
                              .replace(/\D/g, "")
                              .slice(0, 4),
                          }))
                        }
                        placeholder="0000"
                        aria-label={`Pickup code of ${openInvoice.invoiceNumber}`}
                        className="h-9 w-24 rounded-lg border bg-background px-2 text-center font-mono tracking-widest outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                    ) : null}
                    <Button
                      size="sm"
                      className="gap-1.5 bg-emerald-600 hover:bg-emerald-700"
                      disabled={
                        busy ||
                        !openInvoice.fulfillmentMode ||
                        (pickup && otp.length !== 4)
                      }
                      title={
                        openInvoice.fulfillmentMode
                          ? undefined
                          : "Choose the delivery mode first"
                      }
                      onClick={() =>
                        pickup
                          ? verifyPickup.mutate({
                              invoiceId: openInvoice.id,
                              otp,
                            })
                          : setConfirmComplete(openInvoice)
                      }
                    >
                      {completing ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="size-4" />
                      )}
                      Order Complete
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1.5 border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
                      disabled={busy}
                      onClick={() => {
                        setCancelReason("");
                        setCancelWhole(false);
                        setCancelTarget(openInvoice);
                      }}
                    >
                      <XCircle className="size-4" />
                      Cancel Invoice
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1.5 border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
                      disabled={busy}
                      onClick={() => {
                        setCancelReason("");
                        setCancelWhole(true);
                        setCancelTarget(openInvoice);
                      }}
                    >
                      <XCircle className="size-4" />
                      Cancel Order
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}
      </Panel>

      <Dialog
        open={!!confirmComplete}
        onOpenChange={(open) => {
          if (!open) setConfirmComplete(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Complete {confirmComplete?.invoiceNumber}?
            </DialogTitle>
            <DialogDescription>
              It will be marked delivered without a delivery man. The customer
              receives it from their Purchase Order.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmComplete(null)}>
              Back
            </Button>
            <Button
              className="bg-emerald-600 hover:bg-emerald-700"
              disabled={completeInvoice.isPending}
              onClick={() =>
                confirmComplete && completeInvoice.mutate(confirmComplete.id)
              }
            >
              {completeInvoice.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : null}
              Order Complete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!cancelTarget}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {cancelWhole
                ? `Cancel order ${order?.orderNumber ?? ""}?`
                : `Cancel ${cancelTarget?.invoiceNumber}?`}
            </DialogTitle>
            <DialogDescription>
              {cancelWhole
                ? "Every open invoice and the rest of the order are cancelled. Stock goes back to your warehouse and the customer owes nothing."
                : "Only this invoice is cancelled. Its stock goes back to your warehouse and its quantities won't be invoiced again."}
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={cancelReason}
            maxLength={500}
            onChange={(event) => setCancelReason(event.target.value)}
            placeholder="Reason, e.g. the customer didn't take the order"
            aria-label="Reason"
            className="min-h-20"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelTarget(null)}>
              Back
            </Button>
            <Button
              variant="destructive"
              disabled={
                cancelInvoice.isPending ||
                cancelOrder.isPending ||
                cancelReason.trim().length < 3
              }
              onClick={() => {
                if (!cancelTarget || !order) return;
                if (cancelWhole) {
                  cancelOrder.mutate({
                    orderId: order.id,
                    reason: cancelReason.trim(),
                  });
                } else {
                  cancelInvoice.mutate({
                    invoiceId: cancelTarget.id,
                    reason: cancelReason.trim(),
                  });
                }
              }}
            >
              {cancelInvoice.isPending || cancelOrder.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : null}
              {cancelWhole ? "Cancel Order" : "Cancel Invoice"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {canInvoice ? (
        <section className="flex flex-col gap-2 rounded-lg border bg-card px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => router.push(LIST_HREF)}
              className="gap-2"
            >
              <XCircle className="size-4" />
              Cancel
            </Button>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={busy}
                onClick={saveDraft}
                className="gap-2"
              >
                <Save className="size-4" />
                Save Draft
              </Button>
              <Button
                disabled={busy || typedLines.length === 0}
                onClick={submit}
                className="gap-2 bg-violet-600 hover:bg-violet-700"
              >
                {generate.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="size-4" />
                )}
                Generate
              </Button>
            </div>
          </div>
          {draftSavedAt ? (
            <p className="text-xs text-muted-foreground">
              Draft saved {formatInvoiceDate(draftSavedAt)} on this device.
            </p>
          ) : null}
        </section>
      ) : null}

      <InvoicePreviewDialog
        invoiceId={viewInvoiceId}
        onClose={() => setViewInvoiceId(null)}
      />
    </div>
  );
}

function InfoRow({
  side,
  label,
  mono,
  children,
}: {
  side: "left" | "right";
  label: string;
  mono?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-[8rem_1fr] gap-2",
        side === "left" ? "sm:col-start-1" : "sm:col-start-2",
      )}
    >
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn("min-w-0 font-medium", mono && "tabular-nums")}>
        {children}
      </dd>
    </div>
  );
}

function Notice({
  tone,
  children,
}: {
  tone: "amber" | "emerald";
  children: ReactNode;
}) {
  const Icon = tone === "amber" ? AlertCircle : CheckCircle2;
  return (
    <section
      className={cn(
        "flex items-start gap-2 rounded-lg border px-4 py-3 text-sm",
        tone === "amber"
          ? "border-amber-200 bg-amber-50 text-amber-900"
          : "border-emerald-200 bg-emerald-50 text-emerald-900",
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </section>
  );
}

/**
 * Self Pickup · Internal Delivery · 3rd Party Delivery, in one row, with the
 * full labels on a phone too (client mobile document 2026-12-18): smaller
 * text there, and a label may take two lines rather than leave the row.
 */
function DeliveryModeBar({
  value,
  onChange,
  disabled,
}: {
  value: DeliveryOption;
  onChange: (value: DeliveryOption) => void;
  disabled?: boolean;
}) {
  const isMobile = useIsMobile();
  const options: {
    value: DeliveryOption;
    label: string;
    soon?: boolean;
  }[] = [
    { value: "self_pickup", label: "Self Pickup" },
    { value: "internal_delivery", label: "Internal Delivery" },
    { value: "third_party", label: "3rd Party Delivery", soon: true },
  ];
  return (
    <div
      role="radiogroup"
      aria-label="Delivery mode"
      className={cn(
        "flex flex-nowrap items-center",
        isMobile ? "justify-between gap-2" : "gap-x-6",
      )}
    >
      {options.map((option) => {
        const selected = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled || option.soon}
            title={option.soon ? `${option.label}: coming soon` : option.label}
            aria-label={option.label}
            onClick={() => onChange(option.value)}
            className={cn(
              "flex items-center font-medium disabled:cursor-not-allowed disabled:opacity-50",
              isMobile
                ? "min-w-0 gap-1.5 text-left text-xs leading-tight"
                : "shrink-0 gap-2 whitespace-nowrap text-sm",
            )}
          >
            <span
              className={cn(
                "flex size-4 shrink-0 items-center justify-center rounded-full border-2",
                selected
                  ? "border-violet-600 bg-violet-600"
                  : "border-muted-foreground/40",
              )}
            >
              {selected ? (
                <span className="size-1.5 rounded-full bg-white" />
              ) : null}
            </span>
            {option.label}
            {option.soon && !isMobile ? (
              <span className="text-xs font-normal text-muted-foreground">
                (coming soon)
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
