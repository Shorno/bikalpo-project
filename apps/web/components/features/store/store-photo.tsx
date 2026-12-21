"use client";

import { Camera, Loader2 } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { toast } from "sonner";
import { fileToDataUrl } from "@/lib/cloudinary";
import { orpc } from "@/utils/orpc";

const MAX_MB = 10;

/**
 * The store picture on My Store with a camera button to add or change it
 * (client 2026-12-21). The same picture shows on Follow.
 */
export function StorePhoto({
  image,
  name,
  fallback,
  onSave,
}: {
  image: string | null | undefined;
  name: string;
  /** Icon shown while the store has no picture. */
  fallback: ReactNode;
  /** Stores the uploaded picture's address on the account. */
  onSave: (imageUrl: string) => Promise<unknown>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);

  const upload = async (file: File) => {
    if (file.size > MAX_MB * 1024 * 1024) {
      toast.error(`Choose a picture smaller than ${MAX_MB} MB`);
      return;
    }
    setSaving(true);
    try {
      const result = await orpc.cloudinary.upload.call({
        file: await fileToDataUrl(file),
        folder: "store-photos",
      });
      if (!result.success) throw new Error(result.error);
      await onSave(result.url);
      toast.success("Store picture updated");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Picture could not be saved",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="relative shrink-0">
      <div className="flex size-16 items-center justify-center overflow-hidden rounded-xl bg-white/15 max-sm:size-14">
        {image ? (
          <img src={image} alt={name} className="size-full object-cover" />
        ) : (
          fallback
        )}
      </div>
      <button
        type="button"
        disabled={saving}
        onClick={() => inputRef.current?.click()}
        aria-label={image ? "Change store picture" : "Add store picture"}
        title={image ? "Change store picture" : "Add store picture"}
        className="absolute -right-2 -bottom-2 flex size-8 items-center justify-center rounded-full border bg-background text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-70"
      >
        {saving ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Camera className="size-4" />
        )}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        aria-hidden
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void upload(file);
        }}
      />
    </div>
  );
}
