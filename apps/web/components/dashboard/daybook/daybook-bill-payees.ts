import type {
  DaybookBillEntry,
  DaybookBillPartyType,
} from "@/components/dashboard/daybook/daybook-bill-ledger";
import type { SearchOption } from "@/components/dashboard/daybook/daybook-form";
import { taka } from "@/components/dashboard/daybook/daybook-notifications";
import type { DaybookProductPurchaseEntry } from "@/components/dashboard/daybook/daybook-product-purchase-ledger";
import type { DaybookProductSaleEntry } from "@/components/dashboard/daybook/daybook-product-sale-ledger";

export type DaybookBillPayeeOption = {
  id: string;
  name: string;
  partyType: DaybookBillPartyType;
  previousBillAmount: number;
  source: "bill" | "customer" | "purchase" | "sale" | "supplier";
  subtitle: string;
};

export type ExternalBillPayee = {
  company?: string | null;
  currentPayable?: number | string | null;
  id: number | string;
  name: string;
  phone?: string | null;
};

const WALK_IN_CUSTOMER = "Walk-in Customer";

function normalizeName(name: string) {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

function optionKey(partyType: DaybookBillPartyType, name: string) {
  return `${partyType}:${normalizeName(name)}`;
}

function addPayeeOption(
  options: Map<string, DaybookBillPayeeOption>,
  input: Omit<DaybookBillPayeeOption, "id" | "previousBillAmount"> & {
    previousBillAmount?: number;
  },
) {
  const name = input.name.trim();

  if (!name) {
    return;
  }

  const key = optionKey(input.partyType, name);
  const existing = options.get(key);

  const nextAmount = input.previousBillAmount ?? 0;
  const existingAmount = existing?.previousBillAmount ?? 0;
  const shouldUseLargestAmount =
    (existing?.source === "supplier" && existingAmount > 0) ||
    (input.source === "supplier" && nextAmount > 0);

  options.set(key, {
    id: existing?.id ?? key,
    name: existing?.name ?? name,
    partyType: input.partyType,
    previousBillAmount: shouldUseLargestAmount
      ? Math.max(existingAmount, nextAmount)
      : existingAmount + nextAmount,
    source:
      existingAmount > 0 ? (existing?.source ?? input.source) : input.source,
    subtitle: existing?.subtitle ?? input.subtitle,
  });
}

export function buildDefaultBillPayeeOptions(partyType: DaybookBillPartyType) {
  const options = new Map<string, DaybookBillPayeeOption>();
  // Only the business's own names: no sample ones (client 2026-12-21).
  if (partyType === "customer") {
    addPayeeOption(options, {
      name: WALK_IN_CUSTOMER,
      partyType,
      source: partyType,
      subtitle: "Customer",
    });
  }

  return options;
}

export function buildDaybookBillPayeeOptions(input: {
  bills: DaybookBillEntry[];
  externalPayees?: ExternalBillPayee[];
  partyType: DaybookBillPartyType;
  productPurchases?: DaybookProductPurchaseEntry[];
  productSales?: DaybookProductSaleEntry[];
}) {
  const options = buildDefaultBillPayeeOptions(input.partyType);

  for (const payee of input.externalPayees ?? []) {
    addPayeeOption(options, {
      name: payee.name,
      partyType: input.partyType,
      previousBillAmount: Number(payee.currentPayable ?? 0),
      source: input.partyType,
      subtitle:
        payee.company?.trim() ||
        payee.phone?.trim() ||
        (input.partyType === "supplier" ? "Supplier" : "Customer"),
    });
  }

  for (const bill of input.bills) {
    if (bill.partyType !== input.partyType) {
      continue;
    }

    addPayeeOption(options, {
      name: bill.partyName,
      partyType: bill.partyType,
      previousBillAmount: bill.amountDue,
      source: "bill",
      subtitle: bill.partyType === "supplier" ? "Supplier" : "Customer",
    });
  }

  if (input.partyType === "supplier") {
    for (const purchase of input.productPurchases ?? []) {
      if (purchase.paymentType !== "due") {
        continue;
      }

      addPayeeOption(options, {
        name: purchase.supplier,
        partyType: "supplier",
        previousBillAmount: purchase.total,
        source: "purchase",
        subtitle: "Supplier due",
      });
    }
  }

  if (input.partyType === "customer") {
    for (const sale of input.productSales ?? []) {
      if (sale.paymentType !== "due") {
        continue;
      }

      addPayeeOption(options, {
        name: sale.customer,
        partyType: "customer",
        previousBillAmount: sale.totalSales,
        source: "sale",
        subtitle: "Customer due",
      });
    }
  }

  return Array.from(options.values());
}

/** Suppliers or customers as rows of a search list, the most owed first. */
export function toPayeeSearchOptions(
  options: DaybookBillPayeeOption[],
): SearchOption[] {
  return options
    .toSorted(
      (first, second) =>
        second.previousBillAmount - first.previousBillAmount ||
        first.name.localeCompare(second.name),
    )
    .map((option) => ({
      // "Supplier" under a supplier says nothing; a phone or company does.
      detail:
        /^(supplier|customer)( due)?$/i.test(option.subtitle) ||
        normalizeName(option.subtitle) === normalizeName(option.name)
          ? undefined
          : option.subtitle,
      id: option.id,
      name: option.name,
      note:
        option.previousBillAmount > 0
          ? `Due ${taka(option.previousBillAmount)}`
          : undefined,
    }));
}

export function findPayee(options: DaybookBillPayeeOption[], name: string) {
  const wanted = normalizeName(name);
  return wanted
    ? options.find((option) => normalizeName(option.name) === wanted)
    : undefined;
}
