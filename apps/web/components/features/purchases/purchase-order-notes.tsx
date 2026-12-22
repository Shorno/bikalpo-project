"use client";

import { FileText, FileUp, ImageIcon, Loader2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { fileToDataUrl } from "@/lib/cloudinary";
import { cn } from "@/lib/utils";
import { client } from "@/utils/orpc";

export type PurchaseOrderProof = {
  url: string;
  name: string;
  kind: "pdf" | "image";
  size: number;
  uploadedAt: string;
};

export type PurchaseOrderNotesInput = {
  note: string;
  proofs: PurchaseOrderProof[];
};

const MAX_PROOFS = 5;
const MAX_NOTE = 1000;
const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPT = "application/pdf,image/jpeg,image/png,image/webp";

function formatSize(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/**
 * Note + Upload Proof (client document, 2026-12). The buyer writes the note
 * and attaches PDFs or photos; the supplier's note shows above, read-only.
 * Without `onSave` everything is read-only.
 *
 * `part` shows one half only: the detail page puts the note beside the
 * totals and Upload Proof beside the Payment Summary (client 2026-12-08).
 * Each half saves the other half's server copy unchanged.
 */
export function PurchaseOrderNotes({
  note,
  supplierNote,
  proofs,
  onSave,
  part,
  placeholder = "Write a note about this purchase…",
}: {
  part?: "note" | "proofs";
  placeholder?: string;
  note: string | null;
  supplierNote: string | null;
  proofs: PurchaseOrderProof[];
  onSave?: (input: PurchaseOrderNotesInput) => Promise<unknown>;
}) {
  const savedNote = note ?? "";
  const [draft, setDraft] = useState(savedNote);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // Follow the server copy after a save or refetch.
  useEffect(() => setDraft(savedNote), [savedNote]);

  const dirty = draft.trim() !== savedNote.trim();
  const editable = Boolean(onSave);

  const save = async (input: PurchaseOrderNotesInput, success: string) => {
    if (!onSave) return;
    setSaving(true);
    try {
      await onSave(input);
      toast.success(success);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save");
    } finally {
      setSaving(false);
    }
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
        folder: "purchase-order-proofs",
      });
      if (!result.success || !result.kind) throw new Error(result.error);
      await save(
        {
          note: savedNote,
          proofs: [
            ...proofs,
            {
              url: result.url,
              name: file.name,
              kind: result.kind,
              size: result.size,
              uploadedAt: new Date().toISOString(),
            },
          ],
        },
        `${file.name} uploaded`,
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const remove = (url: string) =>
    save(
      { note: savedNote, proofs: proofs.filter((proof) => proof.url !== url) },
      "File removed",
    );

  const busy = saving || uploading;
  const showNote = part !== "proofs";
  const showProofs = part !== "note";

  return (
    <div className="space-y-4 text-sm">
      {showNote && supplierNote ? (
        <div className="rounded-md bg-muted/50 px-3 py-2">
          <p className="text-xs text-muted-foreground">Supplier note</p>
          <p className="whitespace-pre-wrap">{supplierNote}</p>
        </div>
      ) : null}

      {showNote ? (
        <div className="space-y-2">
          <label
            htmlFor="purchase-order-note"
            className="text-xs font-medium text-muted-foreground"
          >
            Your note
          </label>
          {editable ? (
            <>
              <Textarea
                id="purchase-order-note"
                value={draft}
                maxLength={MAX_NOTE}
                onChange={(event) => setDraft(event.target.value)}
                placeholder={placeholder}
                className="min-h-20 resize-y"
              />
              {dirty ? (
                <div className="flex justify-end gap-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => setDraft(savedNote)}
                  >
                    Discard
                  </Button>
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      save({ note: draft.trim(), proofs }, "Note saved")
                    }
                  >
                    {saving ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : null}
                    Save note
                  </Button>
                </div>
              ) : null}
            </>
          ) : (
            <p
              id="purchase-order-note"
              className={cn(
                "whitespace-pre-wrap",
                !savedNote && "text-muted-foreground",
              )}
            >
              {savedNote || "No note on this order."}
            </p>
          )}
        </div>
      ) : null}

      {showProofs ? (
        <div className="space-y-2">
          {/* With `part` the surrounding panel carries the title. */}
          {part ? null : (
            <p className="text-xs font-medium text-muted-foreground">
              Upload Proof
            </p>
          )}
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
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {formatSize(proof.size)}
                  </span>
                  {editable ? (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7 shrink-0"
                      disabled={busy}
                      aria-label={`Remove ${proof.name}`}
                      onClick={() => void remove(proof.url)}
                    >
                      <X className="size-3.5" />
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : !editable ? (
            <p className="text-muted-foreground">No files attached.</p>
          ) : null}

          {editable && proofs.length < MAX_PROOFS ? (
            <>
              <input
                ref={fileInput}
                type="file"
                accept={ACCEPT}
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
                <span className="font-medium">
                  {uploading ? "Uploading…" : "Upload Photo / File"}
                </span>
                <span className="text-xs text-muted-foreground">
                  PDF, JPG, PNG or WebP · up to 10 MB
                </span>
              </button>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
