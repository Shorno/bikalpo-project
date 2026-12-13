"use client";

import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  Filter,
  Inbox,
  Loader2,
  Package,
  Plus,
  Search,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ElementType, useEffect, useMemo, useRef, useState } from "react";
import {
  ESTIMATE_STATUS_LABEL,
  ESTIMATE_STATUS_TONE,
} from "@/components/features/estimates/warehouse-estimate-detail";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";

type EstimateStatus =
  | "draft"
  | "pending"
  | "sent"
  | "approved"
  | "rejected"
  | "converted";
type StatusFilter = EstimateStatus | "all";
type DirectionFilter = "all" | "sent" | "received";
type EstimateDirection = "sent" | "received";
type DiscountFilter = "all" | "above_5" | "above_10";
type DateFilter = "all" | "today" | "this_week" | "this_month";
type SortBy = "latest" | "highest_value" | "highest_discount";
type Risk = "low" | "medium" | "high";
type EstimateRow = {
  id: number;
  estimateNumber: string;
  createdAt: string | Date;
  status: EstimateStatus;
  subtotal: string | number;
  discount: string | number;
  discountPercent: string | number;
  total: string | number;
  convertedOrderId?: number | null;
  itemCount: number;
  risk: Risk;
  direction: EstimateDirection;
  canManage: boolean;
  customer?: {
    id: string;
    name: string | null;
    phoneNumber?: string | null;
    shopName?: string | null;
    warehouseName?: string | null;
  } | null;
  salesman?: {
    id: string;
    name: string | null;
    email?: string | null;
  } | null;
  warehouse?: {
    id: string;
    name: string | null;
    phoneNumber?: string | null;
    warehouseName?: string | null;
    email?: string | null;
  } | null;
  counterparty?: {
    id: string;
    name: string | null;
    phoneNumber?: string | null;
    email?: string | null;
    type: "retailer" | "warehouse";
  } | null;
};

type EstimateExportRow = {
  estimateNumber: string;
  date: string | Date;
  direction: EstimateDirection;
  counterparty: string;
  customer: string;
  salesman: string;
  total: number;
  discountPercent: number;
  status: EstimateStatus;
  risk: Risk;
};

const statusOptions: Array<{ value: StatusFilter; label: string }> = [
  { value: "all", label: "All Status" },
  { value: "pending", label: "Pending Approval" },
  { value: "sent", label: "Sent" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "converted", label: "Converted" },
];

const discountOptions: Array<{ value: DiscountFilter; label: string }> = [
  { value: "all", label: "All Discounts" },
  { value: "above_5", label: "5%+" },
  { value: "above_10", label: "10%+" },
];

const dateOptions: Array<{ value: DateFilter; label: string }> = [
  { value: "all", label: "All Dates" },
  { value: "today", label: "Today" },
  { value: "this_week", label: "This Week" },
  { value: "this_month", label: "This Month" },
];

const sortOptions: Array<{ value: SortBy; label: string }> = [
  { value: "latest", label: "Latest" },
  { value: "highest_value", label: "Highest Value" },
  { value: "highest_discount", label: "Highest Discount" },
];

const directionTabs: Array<{
  value: DirectionFilter;
  label: string;
  icon: ElementType;
}> = [
  { value: "all", label: "All", icon: Package },
  { value: "sent", label: "Sent", icon: ArrowUpRight },
  { value: "received", label: "Received", icon: ArrowDownLeft },
];

function formatMoney(value: string | number | null | undefined) {
  return `৳${Number(value ?? 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(value: string | Date | null | undefined) {
  if (!value) return "N/A";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "N/A";
  return new Intl.DateTimeFormat("en-BD", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function getCounterpartyName(estimate: EstimateRow) {
  if (estimate.counterparty?.name) return estimate.counterparty.name;
  if (estimate.direction === "sent") {
    return (
      estimate.customer?.shopName ??
      estimate.customer?.warehouseName ??
      estimate.customer?.name ??
      "Customer"
    );
  }
  return (
    estimate.warehouse?.warehouseName ??
    estimate.warehouse?.name ??
    "Seller Warehouse"
  );
}

function getEstimateStatusLabel(estimate: EstimateRow) {
  return ESTIMATE_STATUS_LABEL[estimate.status];
}

function getExportStatusLabel(row: EstimateExportRow) {
  return ESTIMATE_STATUS_LABEL[row.status];
}

function generatePageNumbers(current: number, total: number) {
  const pages: Array<number | "..."> = [];
  for (let page = 1; page <= total; page++) {
    if (page === 1 || page === total || Math.abs(page - current) <= 1) {
      pages.push(page);
    } else if (pages[pages.length - 1] !== "...") {
      pages.push("...");
    }
  }
  return pages;
}

export default function WarehouseEstimateManagementPage() {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [direction, setDirection] = useState<DirectionFilter>("all");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [discountLevel, setDiscountLevel] = useState<DiscountFilter>("all");
  const [salesmanId, setSalesmanId] = useState("all");
  const [counterpartyId, setCounterpartyId] = useState("all");
  const [dateRange, setDateRange] = useState<DateFilter>("this_month");
  const [sortBy, setSortBy] = useState<SortBy>("latest");

  const timerRef = useRef<ReturnType<typeof setTimeout>>(null);
  useEffect(() => {
    timerRef.current = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 350);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [search]);

  const queryInput = useMemo(
    () => ({
      search: debouncedSearch || undefined,
      direction,
      status,
      discountLevel,
      salesmanId: salesmanId === "all" ? undefined : salesmanId,
      counterpartyId: counterpartyId === "all" ? undefined : counterpartyId,
      dateRange,
      sortBy,
      page,
      limit: 20,
    }),
    [
      counterpartyId,
      dateRange,
      debouncedSearch,
      direction,
      discountLevel,
      page,
      salesmanId,
      sortBy,
      status,
    ],
  );

  const estimatesQuery = useQuery({
    queryKey: ["warehouseEstimate", "list", queryInput],
    queryFn: () => orpc.warehouseEstimate.listEstimates.call(queryInput),
  });

  const data = estimatesQuery.data;
  const estimates = (data?.estimates ?? []) as EstimateRow[];
  const summary = data?.summary ?? {
    total: 0,
    pending: 0,
    approved: 0,
    sent: 0,
    converted: 0,
    highRisk: 0,
    totalValue: 0,
    sentEstimates: 0,
    receivedEstimates: 0,
  };
  const exportData = (data?.exportRows ?? []) as EstimateExportRow[];
  const salesmen = data?.filterOptions?.salesmen ?? [];
  const counterparties =
    data?.filterOptions?.counterparties ?? data?.filterOptions?.customers ?? [];
  const pagination = data?.pagination;
  const totalPages = pagination?.totalPages ?? 1;
  const totalCount = pagination?.totalCount ?? 0;
  const showFrom = totalCount > 0 ? (page - 1) * 20 + 1 : 0;
  const showTo = Math.min(page * 20, totalCount);

  const setFilter = (fn: () => void) => {
    fn();
    setPage(1);
  };

  const selectDirection = (nextDirection: DirectionFilter) => {
    setDirection(nextDirection);
    setPage(1);
  };

  const clearFilters = () => {
    setSearch("");
    setDirection("all");
    setStatus("all");
    setDiscountLevel("all");
    setSalesmanId("all");
    setCounterpartyId("all");
    setDateRange("this_month");
    setSortBy("latest");
    setPage(1);
  };

  const exportRows = () => {
    const rows = exportData;
    if (rows.length === 0) return;
    const headers = [
      "Estimate ID",
      "Date",
      "Direction",
      "Counterparty",
      "Salesman",
      "Total",
      "Discount %",
      "Status",
      "Risk",
    ];
    const csv = [
      headers.join(","),
      ...rows.map((row) =>
        [
          row.estimateNumber,
          formatDate(row.date),
          row.direction,
          row.counterparty,
          row.salesman,
          row.total,
          row.discountPercent,
          getExportStatusLabel(row),
          row.risk,
        ]
          .map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`)
          .join(","),
      ),
    ].join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "warehouse-estimates.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Estimates</h1>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={exportRows}
            disabled={!data?.exportRows?.length}
            className="h-9 gap-2"
          >
            <Download className="h-4 w-4" />
            Export
          </Button>
          <Button asChild className="h-9 gap-2">
            <Link href="/warehouse/dashboard/estimates/create">
              <Plus className="h-4 w-4" />
              Create Estimate
            </Link>
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border bg-background shadow-sm">
        <div className="flex flex-wrap items-center gap-2 border-b bg-muted/30 px-4 py-3">
          <div className="relative flex-1 sm:min-w-64">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Estimate ID / counterparty / salesman..."
              className="h-9 pl-9"
            />
          </div>
          <CompactSelect
            value={status}
            onChange={(value) =>
              setFilter(() => setStatus(value as StatusFilter))
            }
            options={statusOptions}
          />
          <CompactSelect
            value={discountLevel}
            onChange={(value) =>
              setFilter(() => setDiscountLevel(value as DiscountFilter))
            }
            options={discountOptions}
          />
          <Select
            value={salesmanId}
            onValueChange={(value) => setFilter(() => setSalesmanId(value))}
          >
            <SelectTrigger className="h-9 w-[160px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Salesmen</SelectItem>
              {salesmen.map((salesman: { id: string; name: string | null }) => (
                <SelectItem key={salesman.id} value={salesman.id}>
                  {salesman.name ?? "Unnamed salesman"}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={counterpartyId}
            onValueChange={(value) => setFilter(() => setCounterpartyId(value))}
          >
            <SelectTrigger className="h-9 w-[160px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Counterparties</SelectItem>
              {counterparties.map(
                (counterparty: { id: string; name: string | null }) => (
                  <SelectItem key={counterparty.id} value={counterparty.id}>
                    {counterparty.name ?? "Unnamed counterparty"}
                  </SelectItem>
                ),
              )}
            </SelectContent>
          </Select>
          <CompactSelect
            value={dateRange}
            onChange={(value) =>
              setFilter(() => setDateRange(value as DateFilter))
            }
            options={dateOptions}
          />
          <CompactSelect
            value={sortBy}
            onChange={(value) => setFilter(() => setSortBy(value as SortBy))}
            options={sortOptions}
          />
          <Button
            variant="outline"
            onClick={clearFilters}
            className="h-9 gap-2"
          >
            <Filter className="h-4 w-4" />
            Clear
          </Button>
          {estimatesQuery.isFetching && (
            <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Refreshing
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 overflow-x-auto border-b px-4 py-2">
          {directionTabs.map((tab) => {
            const active = direction === tab.value;
            const Icon = tab.icon;
            const count =
              tab.value === "sent"
                ? summary.sentEstimates
                : tab.value === "received"
                  ? summary.receivedEstimates
                  : summary.total;

            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => selectDirection(tab.value)}
                className={cn(
                  "inline-flex h-8 items-center gap-2 rounded-md px-3 text-sm font-medium transition-colors",
                  active
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
                <Badge
                  variant={active ? "secondary" : "outline"}
                  className="h-5 min-w-5 justify-center px-1.5 text-[10px]"
                >
                  {count.toLocaleString("en-BD")}
                </Badge>
              </button>
            );
          })}
        </div>

        {estimatesQuery.isLoading ? (
          <TableSkeleton />
        ) : estimatesQuery.isError ? (
          <EmptyState
            icon={AlertTriangle}
            title="Failed to load estimates"
            description="Try refreshing or adjusting your filters."
            action={
              <Button onClick={() => estimatesQuery.refetch()}>Retry</Button>
            }
          />
        ) : estimates.length === 0 ? (
          <EmptyState
            icon={Inbox}
            title="No estimates found"
            description="Sent and received estimates matching this view will appear here."
            action={
              <Button variant="outline" onClick={clearFilters}>
                Clear Filters
              </Button>
            }
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30 hover:bg-muted/30">
                <TableHead className="px-4 text-xs font-semibold uppercase tracking-wider">
                  ID
                </TableHead>
                <TableHead className="px-4 text-xs font-semibold uppercase tracking-wider">
                  Name
                </TableHead>
                <TableHead className="px-4 text-right text-xs font-semibold uppercase tracking-wider">
                  Item
                </TableHead>
                <TableHead className="px-4 text-right text-xs font-semibold uppercase tracking-wider">
                  Amount
                </TableHead>
                <TableHead className="px-4 text-xs font-semibold uppercase tracking-wider">
                  Status
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {/* The client's five columns (2026-12-13). A row opens the
                  estimate, where Approve, Send, Edit and Delete live. */}
              {estimates.map((estimate) => (
                <TableRow
                  key={estimate.id}
                  className="cursor-pointer"
                  onClick={() =>
                    router.push(`/warehouse/dashboard/estimates/${estimate.id}`)
                  }
                >
                  <TableCell className="px-4 py-3">
                    <Link
                      href={`/warehouse/dashboard/estimates/${estimate.id}`}
                      className="font-medium hover:underline"
                      onClick={(event) => event.stopPropagation()}
                    >
                      {estimate.estimateNumber}
                    </Link>
                  </TableCell>
                  <TableCell className="px-4 py-3">
                    <span className="block max-w-56 truncate font-medium">
                      {getCounterpartyName(estimate)}
                    </span>
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right tabular-nums">
                    {estimate.itemCount.toLocaleString("en-BD")}
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right font-medium tabular-nums">
                    {formatMoney(estimate.total)}
                  </TableCell>
                  <TableCell className="px-4 py-3">
                    <Badge
                      variant="outline"
                      className={cn(
                        "border",
                        ESTIMATE_STATUS_TONE[estimate.status],
                      )}
                    >
                      {getEstimateStatusLabel(estimate)}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        {!estimatesQuery.isLoading &&
          !estimatesQuery.isError &&
          totalCount > 0 && (
            <div className="flex flex-col gap-3 border-t px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-sm text-muted-foreground">
                Showing {showFrom}-{showTo} of {totalCount} estimates
              </span>
              <div className="flex items-center gap-1.5">
                <PageButton disabled={page <= 1} onClick={() => setPage(1)}>
                  <ChevronsLeft className="h-4 w-4" />
                </PageButton>
                <PageButton
                  disabled={page <= 1}
                  onClick={() => setPage((current) => current - 1)}
                >
                  <ChevronLeft className="h-4 w-4" />
                </PageButton>
                {generatePageNumbers(page, totalPages).map(
                  (pageNumber, index) =>
                    pageNumber === "..." ? (
                      <span
                        key={`dots-${index}`}
                        className="px-1 text-xs text-muted-foreground"
                      >
                        ...
                      </span>
                    ) : (
                      <Button
                        key={pageNumber}
                        variant={pageNumber === page ? "default" : "outline"}
                        size="icon"
                        className="h-8 w-8 text-xs"
                        onClick={() => setPage(pageNumber)}
                      >
                        {pageNumber}
                      </Button>
                    ),
                )}
                <PageButton
                  disabled={page >= totalPages}
                  onClick={() => setPage((current) => current + 1)}
                >
                  <ChevronRight className="h-4 w-4" />
                </PageButton>
                <PageButton
                  disabled={page >= totalPages}
                  onClick={() => setPage(totalPages)}
                >
                  <ChevronsRight className="h-4 w-4" />
                </PageButton>
              </div>
            </div>
          )}
      </div>
    </div>
  );
}

function CompactSelect({
  value,
  options,
  onChange,
}: {
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="h-9 w-[150px]">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: typeof Inbox;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="grid min-h-[320px] place-items-center text-center">
      <div>
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-muted">
          <Icon className="h-6 w-6 text-muted-foreground" />
        </div>
        <h2 className="mt-3 font-semibold">{title}</h2>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          {description}
        </p>
        {action && <div className="mt-4">{action}</div>}
      </div>
    </div>
  );
}

function TableSkeleton() {
  return (
    <div className="divide-y">
      {Array.from({ length: 8 }).map((_, index) => (
        <div key={index} className="flex items-center gap-4 px-4 py-3.5">
          <div className="h-4 w-36 animate-pulse rounded bg-muted" />
          <div className="h-4 w-24 animate-pulse rounded bg-muted" />
          <div className="h-4 w-32 animate-pulse rounded bg-muted" />
          <div className="ml-auto h-4 w-16 animate-pulse rounded bg-muted" />
          <div className="h-5 w-20 animate-pulse rounded-full bg-muted" />
        </div>
      ))}
    </div>
  );
}

function PageButton({
  children,
  disabled,
  onClick,
}: {
  children: React.ReactNode;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      variant="outline"
      size="icon"
      className="h-8 w-8"
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}
