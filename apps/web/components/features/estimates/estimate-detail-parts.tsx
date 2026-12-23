import {
  CheckCircle2,
  Clock,
  FilePen,
  Hourglass,
  Repeat2,
  XCircle,
} from "lucide-react";
import type { ReactNode } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { estimateLineName } from "./estimate-line";

/**
 * Pieces the estimate pages share with the Purchase Order pages (client
 * 2026-12-17: estimate list and detail must look exactly like the purchase
 * order list and detail, on a phone too).
 */

/** One icon per status word, for the phone list where only the icon fits. */
const STATUS_ICON: Record<string, ReactNode> = {
  draft: <FilePen aria-hidden="true" className="size-3.5" />,
  pending: <Clock aria-hidden="true" className="size-3.5" />,
  sent: <Hourglass aria-hidden="true" className="size-3.5" />,
  waiting: <Hourglass aria-hidden="true" className="size-3.5" />,
  approved: <CheckCircle2 aria-hidden="true" className="size-3.5" />,
  rejected: <XCircle aria-hidden="true" className="size-3.5" />,
  converted: <Repeat2 aria-hidden="true" className="size-3.5" />,
};

/**
 * An estimate's status in the Purchase Order badge style. `iconOnly` keeps
 * the word for screen readers and a tooltip, for the narrow phone list.
 */
export function EstimateStatusBadge({
  status,
  label,
  tone,
  iconOnly,
}: {
  status: string;
  label: string;
  tone: string;
  iconOnly?: boolean;
}) {
  return (
    <span
      title={label}
      className={cn(
        "inline-flex items-center gap-1 rounded-md border font-medium",
        iconOnly ? "size-7 justify-center" : "px-2 py-0.5 text-xs",
        tone,
      )}
    >
      {STATUS_ICON[status]}
      {iconOnly ? <span className="sr-only">{label}</span> : label}
    </span>
  );
}

/** "261224-M5OH" on the phone list: the end is what tells two apart. */
export function shortEstimateId(estimateNumber: string) {
  return estimateNumber.replace(/^[A-Z]+-(20)?/, "");
}

/** Column widths of the phone list: the same as the Purchase Order list. */
export function EstimateListPhoneColumns() {
  return (
    <colgroup>
      <col className="w-[31%]" />
      <col className="w-[26%]" />
      <col className="w-[11%]" />
      <col className="w-[18%]" />
      <col className="w-[14%]" />
    </colgroup>
  );
}

type EstimateTableItem = {
  id: number | string;
  productCode?: string | null;
  productLabel?: string | null;
  productName: string;
  saleType?: string | null;
  variantSize?: string | null;
  productSize?: string | null;
  quantity: number;
  unitPrice: string | number;
  totalPrice: string | number;
};

const money = (value: string | number | null | undefined) =>
  `৳${Number(value ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/**
 * The estimate's products, laid out as on the Purchase Order detail.
 * Computer: Product ID, Product Name, Variant, Qty, Rate, Value. Phone:
 * "Product - Type" with the Product ID under it, the Variant, and the Rate
 * with the quantity under it.
 */
export function EstimateProductTable({
  items,
  isMobile,
}: {
  items: EstimateTableItem[];
  isMobile: boolean;
}) {
  return (
    <Table className={isMobile ? "table-fixed text-xs" : undefined}>
      {isMobile ? (
        <colgroup>
          <col className="w-[52%]" />
          <col className="w-[20%]" />
          <col className="w-[28%]" />
        </colgroup>
      ) : null}
      <TableHeader>
        <TableRow className="bg-muted/40 hover:bg-muted/40">
          {isMobile ? null : <TableHead>Product ID</TableHead>}
          <TableHead>{isMobile ? "Product" : "Product Name"}</TableHead>
          <TableHead>Variant</TableHead>
          {isMobile ? null : <TableHead className="text-right">Qty</TableHead>}
          <TableHead className="text-right">Rate</TableHead>
          {isMobile ? null : (
            <TableHead className="text-right">Value</TableHead>
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => {
          // 13-digit Product Code: Product ID + size + Type.
          const productCode = item.productCode || "—";
          const variant = item.variantSize ?? item.productSize ?? "—";
          const quantity = item.quantity.toLocaleString("en-IN");
          if (isMobile) {
            return (
              <TableRow key={item.id}>
                <TableCell className="whitespace-normal align-top">
                  <span className="block font-medium">
                    {estimateLineName(item)}
                  </span>
                  <span className="block tabular-nums text-muted-foreground">
                    {productCode}
                  </span>
                </TableCell>
                <TableCell className="whitespace-normal align-top">
                  {variant}
                </TableCell>
                <TableCell className="whitespace-normal text-right align-top tabular-nums">
                  <span className="block">{money(item.unitPrice)}</span>
                  <span className="block text-muted-foreground">
                    × {quantity}
                  </span>
                </TableCell>
              </TableRow>
            );
          }
          return (
            <TableRow key={item.id}>
              <TableCell className="tabular-nums text-muted-foreground">
                {productCode}
              </TableCell>
              <TableCell className="font-medium">
                {estimateLineName(item)}
              </TableCell>
              <TableCell>{variant}</TableCell>
              <TableCell className="whitespace-nowrap text-right tabular-nums">
                {quantity}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {money(item.unitPrice)}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {money(item.totalPrice)}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

/**
 * An estimate's Reference (client 2026-12-18): the supplier's salesman with
 * their phone, or Direct when the supplier made it with no salesman.
 */
export function EstimateReferenceValue({
  reference,
}: {
  reference: { name: string; phone: string | null } | null | undefined;
}) {
  if (!reference) return <>Direct (no salesman)</>;
  return (
    <span className="flex flex-col">
      <span>{reference.name}</span>
      {reference.phone ? (
        <span className="text-xs text-muted-foreground tabular-nums">
          {reference.phone}
        </span>
      ) : null}
    </span>
  );
}
