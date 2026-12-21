"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  ChevronsUpDown,
  FileUp,
  Loader2,
  X,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { BackLink } from "@/components/navigation/back-link";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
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
import { Textarea } from "@/components/ui/textarea";
import { useIsMobile } from "@/hooks/use-mobile";
import { fileToDataUrl } from "@/lib/cloudinary";
import { cn } from "@/lib/utils";
import { client, orpc } from "@/utils/orpc";

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

/** PDF or photo up to 10 MB, as on the client's return form. */
function AttachmentPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (url: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [name, setName] = useState("");

  const upload = async (file?: File) => {
    if (!file) return;
    if (file.size > MAX_ATTACHMENT_BYTES) {
      toast.error("Attachment must be 10 MB or smaller");
      return;
    }
    setUploading(true);
    try {
      const result = await client.cloudinary.uploadDocument({
        file: await fileToDataUrl(file),
        folder: "returns",
      });
      if (!result.success) {
        throw new Error(result.error || "Attachment upload failed");
      }
      setName(file.name);
      onChange(result.url);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Attachment upload failed",
      );
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div className="relative">
      <input
        accept="application/pdf,image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(event) => void upload(event.target.files?.[0])}
        ref={input}
        type="file"
      />
      <button
        className="flex min-h-24 w-full flex-col items-center justify-center rounded-md border border-dashed px-3 text-center text-sm hover:bg-muted/40"
        disabled={uploading}
        onClick={() => input.current?.click()}
        type="button"
      >
        {uploading ? (
          <Loader2 className="mb-2 animate-spin" />
        ) : (
          <FileUp className="mb-2" />
        )}
        <span className="max-w-full truncate font-medium">
          {value ? name || "Attachment added" : "Add attachment"}
        </span>
        <span className="text-xs text-muted-foreground">
          PDF or photo, max 10 MB
        </span>
      </button>
      {value ? (
        <Button
          aria-label="Remove attachment"
          className="absolute right-1 top-1"
          onClick={() => {
            setName("");
            onChange("");
          }}
          size="icon"
          variant="ghost"
        >
          <X />
        </Button>
      ) : null}
    </div>
  );
}

/** The client's form marks required fields with an asterisk. */
function Required() {
  return (
    <span aria-hidden="true" className="text-destructive">
      *
    </span>
  );
}

const REASONS = [
  { value: "damaged", label: "Damaged" },
  { value: "wrong_item", label: "Wrong item" },
  { value: "expired", label: "Expired" },
  { value: "other", label: "Other" },
] as const;

type Reason = (typeof REASONS)[number]["value"];

type LineState = Record<number, string>;

function money(value: number) {
  return `৳${(Number.isFinite(value) ? value : 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;
}

type SourceKind = "invoice" | "order" | "none";

const SOURCE_KINDS: Array<{ value: SourceKind; label: string }> = [
  { value: "invoice", label: "Invoice" },
  { value: "order", label: "Order" },
  { value: "none", label: "No reference" },
];

type PickerOption = {
  value: string;
  title: string;
  detail: string;
  amount: number | null;
  search: string;
};

/** Searchable: a buyer can have many delivered invoices and orders. */
function SourcePicker({
  id = "return-source",
  options,
  value,
  onChange,
  placeholder,
  loading,
  disabled,
}: {
  id?: string;
  options: PickerOption[];
  value: string | null;
  onChange: (value: string) => void;
  placeholder: string;
  loading: boolean;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const picked = options.find((row) => row.value === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled || loading}
          className="w-full justify-between font-normal"
        >
          <span className={cn("truncate", !picked && "text-muted-foreground")}>
            {picked
              ? [picked.title, picked.detail].filter(Boolean).join(" · ")
              : loading
                ? "Loading…"
                : placeholder}
          </span>
          <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-(--radix-popover-trigger-width) min-w-72 p-0"
        align="start"
      >
        {/* Plain "contains" match: a typed number finds that number. */}
        <Command
          filter={(text, search) =>
            text.toLowerCase().includes(search.trim().toLowerCase()) ? 1 : 0
          }
        >
          <CommandInput placeholder="Search" />
          <CommandList>
            <CommandEmpty>Nothing found.</CommandEmpty>
            <CommandGroup>
              {options.map((row) => (
                <CommandItem
                  key={row.value}
                  value={row.search}
                  onSelect={() => {
                    onChange(row.value);
                    setOpen(false);
                  }}
                  className="items-start"
                >
                  <Check
                    className={cn(
                      "mt-0.5 size-4",
                      row.value === value ? "opacity-100" : "opacity-0",
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{row.title}</p>
                    {row.detail ? (
                      <p className="truncate text-xs text-muted-foreground">
                        {row.detail}
                      </p>
                    ) : null}
                  </div>
                  {row.amount != null ? (
                    <span className="shrink-0 tabular-nums">
                      {money(row.amount)}
                    </span>
                  ) : null}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

function referenceText(reference: {
  kind: SourceKind;
  invoiceNumber: string | null;
  orderNumber: string | null;
}) {
  if (reference.kind === "invoice") return `Invoice ${reference.invoiceNumber}`;
  if (reference.kind === "order") return `Order ${reference.orderNumber}`;
  return "No reference";
}

export function BuyerCreateReturnForm({
  returnId,
  readOnly = false,
}: {
  returnId?: number;
  readOnly?: boolean;
}) {
  const isMobile = useIsMobile();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<SourceKind>("invoice");
  const [pickedId, setPickedId] = useState<string | null>(null);
  // Name on the client's form: the supplier, searchable; it narrows the
  // invoice and order lists, and picking one of those fills it in.
  const [supplierId, setSupplierId] = useState<string | null>(null);
  const [returnDate, setReturnDate] = useState(() =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(
      new Date(),
    ),
  );
  const [returnRef, setReturnRef] = useState("");
  const [reason, setReason] = useState<Reason>("damaged");
  const [notes, setNotes] = useState("");
  const [attachments, setAttachments] = useState<string[]>([]);
  const [lines, setLines] = useState<LineState>({});

  const sources = useQuery({
    ...orpc.shopOwner.listReturnSources.queryOptions({ input: undefined }),
    enabled: returnId == null,
  });

  const options = useMemo<PickerOption[]>(() => {
    const data = sources.data;
    if (!data) return [];
    const day = (value: string | Date) =>
      new Date(value).toLocaleDateString("en-GB");
    if (kind === "invoice") {
      return data.invoices
        .filter((row) => !supplierId || row.supplierId === supplierId)
        .map((row) => ({
        value: String(row.invoiceId),
        title: row.invoiceNumber,
        detail: `${row.orderNumber} · ${row.supplierName} · ${day(row.createdAt)}`,
        amount: row.amount,
        search: `${row.invoiceNumber} ${row.orderNumber} ${row.supplierName}`,
      }));
    }
    if (kind === "order") {
      return data.orders
        .filter((row) => !supplierId || row.supplierId === supplierId)
        .map((row) => ({
        value: String(row.orderId),
        title: row.orderNumber,
        detail: `${row.supplierName} · ${day(row.createdAt)}`,
        amount: row.amount,
        search: `${row.orderNumber} ${row.supplierName}`,
      }));
    }
    return data.suppliers.map((row) => ({
      value: row.supplierId,
      title: row.name,
      detail: "Anything bought from this supplier",
      amount: null,
      search: row.name,
    }));
  }, [sources.data, kind, supplierId]);

  const supplierOptions = useMemo<PickerOption[]>(
    () =>
      (sources.data?.suppliers ?? []).map((row) => ({
        value: row.supplierId,
        title: row.name,
        detail: "",
        amount: null,
        search: row.name,
      })),
    [sources.data],
  );

  const existing = useQuery({
    ...orpc.shopOwner.getBuyerReturnRequest.queryOptions({
      input: { returnId: returnId! },
    }),
    enabled: returnId != null,
  });

  useEffect(() => {
    if (existing.data) {
      const reference = existing.data.reference;
      setKind(reference.kind);
      setPickedId(
        reference.kind === "invoice"
          ? String(reference.invoiceId)
          : reference.kind === "order"
            ? String(reference.orderId)
            : reference.supplierId,
      );
      setReturnRef(existing.data.returnRef);
      setReturnDate(existing.data.returnDate);
      setNotes(existing.data.notes ?? "");
      setAttachments(existing.data.attachments);
      const next: LineState = {};
      for (const line of existing.data.lines) {
        next[line.orderItemId] =
          line.returnQty > 0 ? String(line.returnQty) : "";
      }
      setLines(next);
      const matched = REASONS.find((row) =>
        existing.data!.reason.toLowerCase().includes(row.label.toLowerCase()),
      );
      if (matched) setReason(matched.value);
    }
  }, [existing.data]);

  const sourceInput =
    kind === "none"
      ? supplierId
        ? { supplierId }
        : null
      : pickedId == null
        ? null
        : kind === "invoice"
          ? { invoiceId: Number(pickedId) }
          : { orderId: Number(pickedId) };

  const catalogQuery = useQuery({
    ...orpc.shopOwner.getReturnCatalog.queryOptions({
      input: sourceInput ?? {},
    }),
    enabled: sourceInput != null && !existing.data,
  });

  const catalog = existing.data
    ? { ...existing.data.reference, lines: existing.data.lines }
    : catalogQuery.data;

  useEffect(() => {
    if (!catalog || existing.data) return;
    setLines((prev) => {
      const next = { ...prev };
      for (const line of catalog.lines) {
        if (next[line.orderItemId] === undefined) next[line.orderItemId] = "";
      }
      return next;
    });
  }, [catalog, existing.data]);

  const subtotal = useMemo(() => {
    if (!catalog) return 0;
    return catalog.lines.reduce((sum, line) => {
      const qty = Number(lines[line.orderItemId] || 0);
      if (!qty) return sum;
      return sum + qty * Number(line.unitPrice);
    }, 0);
  }, [catalog, lines]);

  const buildPayload = () => {
    if (!sourceInput || !catalog) return null;
    return {
      ...sourceInput,
      returnId,
      returnRef: returnRef.trim() || undefined,
      returnDate: returnDate || undefined,
      reason,
      notes: notes.trim() || undefined,
      attachments: attachments.length ? attachments : undefined,
      lines: catalog.lines.map((line) => ({
        orderItemId: line.orderItemId,
        returnQty: Number(lines[line.orderItemId] || 0),
      })),
    };
  };

  const invalidate = async () => {
    await queryClient.invalidateQueries({
      queryKey: orpc.shopOwner.getOwnerReturns.key(),
    });
    await queryClient.invalidateQueries({
      queryKey: orpc.shopOwner.listReturnSources.key(),
    });
  };

  const saveDraft = useMutation({
    mutationFn: (payload: NonNullable<ReturnType<typeof buildPayload>>) =>
      orpc.shopOwner.saveBuyerReturnDraft.call(payload),
    onSuccess: async (data) => {
      toast.success("Draft saved");
      await invalidate();
      if (!returnId) {
        router.replace(`/dashboard/purchase-returns/${data.returnId}/edit`);
      }
    },
    onError: (error) => toast.error(error.message),
  });

  const submit = useMutation({
    mutationFn: (payload: NonNullable<ReturnType<typeof buildPayload>>) =>
      orpc.shopOwner.submitBuyerReturn.call(payload),
    onSuccess: async () => {
      toast.success("Return submitted for approval");
      await invalidate();
      router.push("/dashboard/purchase-returns");
    },
    onError: (error) => toast.error(error.message),
  });

  const cancelReq = useMutation({
    mutationFn: () =>
      orpc.shopOwner.cancelBuyerReturnRequest.call({ returnId: returnId! }),
    onSuccess: async () => {
      toast.success(
        existing.data?.status === "draft" ? "Draft deleted" : "Return cancelled",
      );
      await invalidate();
      router.push("/dashboard/purchase-returns");
    },
    onError: (error) => toast.error(error.message),
  });

  const locked =
    readOnly ||
    existing.data?.readOnly ||
    (existing.data != null && existing.data.status !== "draft");
  const pending =
    saveDraft.isPending || submit.isPending || cancelReq.isPending;
  const kindLabel =
    kind === "invoice" ? "invoice" : kind === "order" ? "order" : "supplier";

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 pb-8">
      <div className="flex items-start justify-between gap-3">
        <div>
          <BackLink
            className="inline-flex items-center gap-2 text-xl font-semibold"
            href="/dashboard/purchase-returns"
          >
            <ArrowLeft className="size-5" />
            {locked ? "Return request" : "Create Return"}
          </BackLink>
        </div>
        <p className="text-right text-sm font-semibold tabular-nums">
          Amount
          <span className="mt-0.5 block text-lg">{money(subtotal)}</span>
        </p>
      </div>

      {/* The client's form (return.pdf): Name, Date, Return Ref, Reason. */}
      {returnId == null || existing.data ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="return-name">
              Name <Required />
            </Label>
            {returnId == null ? (
              <SourcePicker
                id="return-name"
                options={supplierOptions}
                value={supplierId}
                onChange={(value) => {
                  setSupplierId(value);
                  const picked =
                    kind === "invoice"
                      ? sources.data?.invoices.find(
                          (row) => String(row.invoiceId) === pickedId,
                        )
                      : kind === "order"
                        ? sources.data?.orders.find(
                            (row) => String(row.orderId) === pickedId,
                          )
                        : null;
                  if (kind === "none" || picked?.supplierId !== value) {
                    setPickedId(null);
                    setLines({});
                  }
                }}
                placeholder="Search supplier"
                loading={sources.isLoading}
                disabled={locked}
              />
            ) : (
              <Input
                id="return-name"
                value={catalog?.supplier.name ?? ""}
                readOnly
              />
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="return-date">Date</Label>
            <Input
              id="return-date"
              type="date"
              value={returnDate}
              onChange={(event) => setReturnDate(event.target.value)}
              readOnly={locked}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="return-ref">
              Return Ref <Required />
            </Label>
            <Input
              id="return-ref"
              value={returnRef}
              onChange={(event) => setReturnRef(event.target.value)}
              readOnly={locked}
              placeholder="Return reference"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="return-reason">
              Reason <Required />
            </Label>
            <Select
              value={reason}
              onValueChange={(value) => setReason(value as Reason)}
              disabled={locked}
            >
              <SelectTrigger id="return-reason" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REASONS.map((row) => (
                  <SelectItem key={row.value} value={row.value}>
                    {row.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      ) : null}

      {returnId == null ? (
        <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
          <div className="space-y-2">
            <Label>Return from</Label>
            <Select
              value={kind}
              onValueChange={(value) => {
                setKind(value as SourceKind);
                setPickedId(null);
                setLines({});
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SOURCE_KINDS.map((row) => (
                  <SelectItem key={row.value} value={row.value}>
                    {row.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {kind !== "none" ? (
            <div className="space-y-2">
              <Label htmlFor="return-source">
                {kind === "invoice" ? "Invoice" : "Order"}
              </Label>
              <SourcePicker
                options={options}
                value={pickedId}
                onChange={(value) => {
                  setPickedId(value);
                  setLines({});
                  // Picking an invoice or order fills in its supplier.
                  const row =
                    kind === "invoice"
                      ? sources.data?.invoices.find(
                          (item) => String(item.invoiceId) === value,
                        )
                      : sources.data?.orders.find(
                          (item) => String(item.orderId) === value,
                        );
                  if (row?.supplierId) setSupplierId(row.supplierId);
                }}
                placeholder={
                  kind === "invoice"
                    ? "Pick a delivered invoice"
                    : "Pick an order"
                }
                loading={sources.isLoading}
                disabled={locked}
              />
            </div>
          ) : null}
        </div>
      ) : existing.data ? (
        <div className="space-y-2 sm:max-w-md">
          <Label>Return from</Label>
          <Input value={referenceText(existing.data.reference)} readOnly />
        </div>
      ) : null}

      {catalog ? (
        <>
          <h2 className="text-sm font-semibold">Item Entry</h2>
          <div className="overflow-hidden rounded-lg border">
            <Table className={isMobile ? "table-fixed text-xs" : undefined}>
              {isMobile ? (
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead>Product</TableHead>
                    <TableHead>Size</TableHead>
                    <TableHead className="text-right">Return</TableHead>
                  </TableRow>
                </TableHeader>
              ) : (
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead>Product ID</TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead>Variant</TableHead>
                    <TableHead className="text-right">Order</TableHead>
                    <TableHead className="text-right w-24">Return</TableHead>
                  </TableRow>
                </TableHeader>
              )}
              <TableBody>
                {catalog.lines.map((line) => (
                  <TableRow key={line.orderItemId}>
                    {isMobile ? (
                      <>
                        <TableCell className="align-top">
                          <p className="font-medium">{line.productName}</p>
                          <p className="text-muted-foreground">
                            {line.productCode ?? "—"}
                          </p>
                        </TableCell>
                        <TableCell className="align-top">
                          {line.variantLabel}
                        </TableCell>
                        <TableCell className="align-top text-right">
                          <Input
                            inputMode="numeric"
                            className="h-9 w-16 text-right"
                            value={lines[line.orderItemId] ?? ""}
                            onChange={(event) =>
                              setLines((prev) => ({
                                ...prev,
                                [line.orderItemId]: event.target.value,
                              }))
                            }
                            readOnly={locked}
                          />
                          <p className="mt-1 text-muted-foreground">
                            Ordered – {line.orderedQty}
                          </p>
                        </TableCell>
                      </>
                    ) : (
                      <>
                        <TableCell className="font-mono text-xs">
                          {line.productCode ?? "—"}
                        </TableCell>
                        <TableCell>{line.productName}</TableCell>
                        <TableCell>{line.variantLabel}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {line.orderedQty}
                        </TableCell>
                        <TableCell className="text-right">
                          <Input
                            inputMode="numeric"
                            className="ml-auto h-9 w-20 text-right"
                            value={lines[line.orderItemId] ?? ""}
                            onChange={(event) =>
                              setLines((prev) => ({
                                ...prev,
                                [line.orderItemId]: event.target.value,
                              }))
                            }
                            readOnly={locked}
                          />
                        </TableCell>
                      </>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="space-y-2">
            <Label>Note (50 characters)</Label>
            <Textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value.slice(0, 50))}
              maxLength={50}
              readOnly={locked}
              placeholder="Write a short note"
              rows={2}
            />
          </div>

          {!locked ? (
            <div className="space-y-2">
              <Label>Attachment</Label>
              <AttachmentPicker
                value={attachments[0] ?? ""}
                onChange={(url) => setAttachments(url ? [url] : [])}
              />
            </div>
          ) : attachments[0] ? (
            <p className="text-sm">
              <a
                href={attachments[0]}
                target="_blank"
                rel="noreferrer"
                className="text-primary underline"
              >
                View attachment
              </a>
            </p>
          ) : null}

          <div className="flex items-center justify-between rounded-lg border bg-card px-4 py-3">
            <span className="text-sm font-medium">Subtotal</span>
            <span className="font-semibold tabular-nums">
              {money(subtotal)}
            </span>
          </div>

          <footer
            className={cn(
              "flex flex-wrap justify-end gap-2 border-t pt-4",
              locked && "justify-start",
            )}
          >
            <Button variant="outline" asChild>
              <Link href="/dashboard/purchase-returns">Cancel</Link>
            </Button>
            {!locked ? (
              <>
                {existing.data?.status === "draft" ? (
                  <Button
                    variant="outline"
                    className="text-destructive"
                    disabled={pending}
                    onClick={() => {
                      if (window.confirm("Delete this draft return?")) {
                        cancelReq.mutate();
                      }
                    }}
                  >
                    <Trash2 className="size-4" />
                    Delete
                  </Button>
                ) : null}
                <Button
                  variant="secondary"
                  disabled={pending}
                  onClick={() => {
                    const payload = buildPayload();
                    if (payload) saveDraft.mutate(payload);
                  }}
                >
                  {saveDraft.isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : null}
                  Save Draft
                </Button>
                <Button
                  disabled={pending}
                  onClick={() => {
                    if (!returnRef.trim()) {
                      toast.error("Enter a Return Ref");
                      return;
                    }
                    const payload = buildPayload();
                    if (payload) submit.mutate(payload);
                  }}
                >
                  {submit.isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : null}
                  Confirm
                </Button>
              </>
            ) : existing.data?.status === "pending" ? (
              <Button
                variant="destructive"
                disabled={pending}
                onClick={() => cancelReq.mutate()}
              >
                Cancel request
              </Button>
            ) : null}
          </footer>
        </>
      ) : catalogQuery.isError ? (
        <p className="text-sm text-destructive">{catalogQuery.error.message}</p>
      ) : pickedId ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : returnId == null ? (
        <p className="text-sm text-muted-foreground">
          {kind === "none"
            ? "Choose a supplier by Name to start a return."
            : `Choose an ${kindLabel} to start a return.`}
        </p>
      ) : null}
    </div>
  );
}
