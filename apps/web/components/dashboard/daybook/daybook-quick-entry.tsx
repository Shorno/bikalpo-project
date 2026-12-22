"use client";

import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  BanknoteIcon,
  BoxesIcon,
  Building2Icon,
  CalculatorIcon,
  FileTextIcon,
  HandCoinsIcon,
  LandmarkIcon,
  type LucideIcon,
  PackageIcon,
  PackagePlusIcon,
  ReceiptIcon,
  ReceiptTextIcon,
  UsersIcon,
  WalletIcon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { DaybookBillDialog } from "@/components/dashboard/daybook/daybook-bill-dialog";
import { DaybookCustomerAdvanceDialog } from "@/components/dashboard/daybook/daybook-customer-advance-dialog";
import { DaybookExpenseDialog } from "@/components/dashboard/daybook/daybook-expense-dialog";
import { DaybookFixedAssetDialog } from "@/components/dashboard/daybook/daybook-fixed-asset-dialog";
import { DaybookLoanDialog } from "@/components/dashboard/daybook/daybook-loan-dialog";
import { DaybookMoneyMovementDialog } from "@/components/dashboard/daybook/daybook-money-movement-dialog";
import {
  type DashboardPortal,
  portalBasePath,
} from "@/components/dashboard/daybook/daybook-notifications";
import { DaybookOpeningStockDialog } from "@/components/dashboard/daybook/daybook-opening-stock-dialog";
import { DaybookProductPurchaseDialog } from "@/components/dashboard/daybook/daybook-product-purchase-dialog";
import { DaybookProductSaleDialog } from "@/components/dashboard/daybook/daybook-product-sale-dialog";
import { DaybookSupplierAdvanceDialog } from "@/components/dashboard/daybook/daybook-supplier-advance-dialog";
import { cn } from "@/lib/utils";

const DIALOGS = {
  bill: DaybookBillDialog,
  customerAdvance: DaybookCustomerAdvanceDialog,
  expense: DaybookExpenseDialog,
  fixedAsset: DaybookFixedAssetDialog,
  loan: DaybookLoanDialog,
  openingStock: DaybookOpeningStockDialog,
  productPurchase: DaybookProductPurchaseDialog,
  productSale: DaybookProductSaleDialog,
  supplierAdvance: DaybookSupplierAdvanceDialog,
};

type DialogName = keyof typeof DIALOGS | "moneyIn" | "moneyOut";
type Entry = { icon: LucideIcon; label: string } & (
  | { dialog: DialogName }
  | { path: string }
);
type EntryGroup = { entries: Entry[]; fill: string; title: string };

/**
 * Grouped by where the money goes. The same colours mean the same thing in
 * the Transaction list: green in, black out.
 */
const entryGroups = (portal: DashboardPortal): EntryGroup[] => {
  const isWarehouse = portal === "warehouse";
  return [
    {
      entries: [
        { dialog: "productSale", icon: ReceiptIcon, label: "Sale" },
        { icon: CalculatorIcon, label: "POS", path: "pos" },
        {
          icon: HandCoinsIcon,
          label: "Collect",
          path: isWarehouse ? "transactions" : "finance/receivable",
        },
        { dialog: "moneyIn", icon: ArrowDownLeftIcon, label: "Money In" },
        {
          dialog: "customerAdvance",
          icon: UsersIcon,
          label: "Customer Advance",
        },
        { dialog: "loan", icon: LandmarkIcon, label: "Loan" },
      ],
      fill: "bg-emerald-700",
      title: "Money comes in",
    },
    {
      entries: [
        {
          dialog: "productPurchase",
          icon: PackageIcon,
          label: "Create Purchase",
        },
        { dialog: "expense", icon: WalletIcon, label: "Expense" },
        { dialog: "bill", icon: ReceiptTextIcon, label: "Bill" },
        { dialog: "moneyOut", icon: ArrowUpRightIcon, label: "Money Out" },
        {
          dialog: "supplierAdvance",
          icon: BanknoteIcon,
          label: "Supplier Advance",
        },
        { dialog: "fixedAsset", icon: Building2Icon, label: "Fixed Asset" },
      ],
      fill: "bg-foreground",
      title: "Money goes out",
    },
    {
      entries: [
        { dialog: "openingStock", icon: BoxesIcon, label: "Opening Stock" },
        ...(isWarehouse
          ? [{ icon: PackagePlusIcon, label: "Add Stock", path: "stock/add" }]
          : []),
        {
          icon: FileTextIcon,
          label: "Estimate",
          path: isWarehouse ? "estimates" : "open-orders",
        },
      ],
      fill: "bg-primary",
      title: "Stock and estimate",
    },
  ];
};

const tileClass =
  "group flex w-full flex-col items-center gap-2 rounded-lg px-1 py-2 text-center font-medium text-xs leading-tight outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary active:bg-muted";

export function DaybookQuickEntry({
  onClosed,
  portal,
}: {
  /** After an entry window closes: something may have been saved. */
  onClosed: () => void;
  portal: DashboardPortal;
}) {
  const [open, setOpen] = useState<DialogName | null>(null);
  const base = portalBasePath(portal);
  const changeOpen = (next: boolean) => {
    if (next) return;
    setOpen(null);
    onClosed();
  };

  const EntryDialog =
    open && open !== "moneyIn" && open !== "moneyOut" ? DIALOGS[open] : null;

  return (
    <>
      <div className="grid gap-y-3 lg:grid-cols-[2fr_2fr_1fr] lg:gap-x-6">
        {entryGroups(portal).map((group, index) => (
          <div
            className={cn(index > 0 && "lg:border-l lg:pl-6")}
            key={group.title}
          >
            <h3 className="text-muted-foreground text-sm">{group.title}</h3>
            <div
              className={cn(
                "mt-1 grid grid-cols-3 gap-1",
                index === 2 && "lg:grid-cols-2",
              )}
            >
              {group.entries.map((entry) => {
                const content = (
                  <>
                    <span
                      className={cn(
                        "flex size-11 items-center justify-center rounded-xl text-white transition-transform duration-150 group-active:scale-95 motion-reduce:transition-none",
                        group.fill,
                      )}
                    >
                      <entry.icon className="size-5" />
                    </span>
                    {entry.label}
                  </>
                );
                return "path" in entry ? (
                  <Link
                    className={tileClass}
                    href={`${base}/${entry.path}`}
                    key={entry.label}
                  >
                    {content}
                  </Link>
                ) : (
                  <button
                    className={tileClass}
                    key={entry.label}
                    onClick={() => setOpen(entry.dialog)}
                    type="button"
                  >
                    {content}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {/* Only the open one is mounted: each loads its own accounts. */}
      {EntryDialog && (
        <EntryDialog onOpenChange={changeOpen} open scope={portal} />
      )}
      {(open === "moneyIn" || open === "moneyOut") && (
        <DaybookMoneyMovementDialog
          onOpenChange={changeOpen}
          open
          scope={portal}
          type={open === "moneyIn" ? "money_in" : "money_out"}
        />
      )}
    </>
  );
}
