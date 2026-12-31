"use client";

import { type ChangeEvent, useState } from "react";
import { toast } from "sonner";
import { fileToDataUrl } from "@/lib/cloudinary";
import { orpc } from "@/utils/orpc";

const MAX_MB = 10;

/** Uploads one chosen picture and saves its address on the account. */
export function usePhotoUpload({
  folder,
  savedMessage,
  onSave,
}: {
  folder: string;
  savedMessage: string;
  onSave: (imageUrl: string) => Promise<unknown>;
}) {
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
        folder,
      });
      if (!result.success) throw new Error(result.error);
      await onSave(result.url);
      toast.success(savedMessage);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Picture could not be saved",
      );
    } finally {
      setSaving(false);
    }
  };

  return {
    saving,
    /** For a hidden file input that a button opens. */
    inputProps: {
      type: "file",
      accept: "image/jpeg,image/png,image/webp",
      className: "hidden",
      "aria-hidden": true,
      tabIndex: -1,
      onChange: (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) void upload(file);
      },
    } as const,
  };
}
