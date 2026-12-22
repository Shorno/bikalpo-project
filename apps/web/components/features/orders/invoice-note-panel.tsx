"use client";

import { FileText, FileUp, ImageIcon, Loader2, X } from "lucide-react";
import { type Dispatch, type SetStateAction, useRef, useState } from "react";
import { toast } from "sonner";
import { Panel } from "@/components/features/purchases/purchase-order-detail-view";
import type { PurchaseOrderProof } from "@/components/features/purchases/purchase-order-notes";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { fileToDataUrl } from "@/lib/cloudinary";
import { client } from "@/utils/orpc";

const MAX_PROOFS = 5;
const MAX_BYTES = 10 * 1024 * 1024;

/**
 * The Note and Upload Proof of the invoice being made, the same for the
 * wholesaler's Invoicing page and the retailer's order.
 */
export function InvoiceNotePanel({
  note,
  onNoteChange,
  proofs,
  onProofsChange,
  onUploadingChange,
  disabled,
}: {
  note: string;
  onNoteChange: (note: string) => void;
  proofs: PurchaseOrderProof[];
  onProofsChange: Dispatch<SetStateAction<PurchaseOrderProof[]>>;
  /** The invoice waits while a file is on its way. */
  onUploadingChange: (uploading: boolean) => void;
  disabled?: boolean;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const busy = disabled || uploading;
  const markUploading = (value: boolean) => {
    setUploading(value);
    onUploadingChange(value);
  };

  const upload = async (file?: File) => {
    if (!file) return;
    if (file.size > MAX_BYTES) {
      toast.error("The file must be 10 MB or smaller");
      return;
    }
    markUploading(true);
    try {
      const result = await client.cloudinary.uploadDocument({
        file: await fileToDataUrl(file),
        folder: "invoice-proofs",
      });
      if (!result.success || !result.kind) throw new Error(result.error);
      const kind = result.kind;
      onProofsChange((current) => [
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
      markUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  return (
    <Panel title="Note">
      <div className="space-y-4 text-sm">
        <Textarea
          value={note}
          maxLength={1000}
          onChange={(event) => onNoteChange(event.target.value)}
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
                      onProofsChange((current) =>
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
  );
}
