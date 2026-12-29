"use client";

import {
  type BannerPage,
  defaultBanners,
  type ToLetBannerSlide,
  toLetBannerSchema,
} from "@bikalpo-project/api/lib/tolet-banner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Image from "next/image";
import { useId, useState } from "react";
import { toast } from "sonner";
import ImageUploader from "@/components/ImageUploader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { orpc } from "@/utils/orpc";

/** The slides of one page's banner: picture, title and an optional link. */
export function PageBannerForm({ page }: { page: BannerPage }) {
  const id = useId();
  const queryClient = useQueryClient();
  const banner = orpc.toLetBanner.get.queryOptions({ input: { page } });
  const query = useQuery(banner);
  const [draft, setDraft] = useState<ToLetBannerSlide[] | null>(null);
  const [uploading, setUploading] = useState<Record<number, boolean>>({});
  const [error, setError] = useState("");
  const save = useMutation({
    ...orpc.toLetBanner.save.mutationOptions(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: banner.queryKey });
      toast.success("Banner published. The page shows it within a minute.");
    },
  });

  const slides =
    draft ??
    (query.data?.slides.length ? query.data.slides : defaultBanners[page]);
  const busy = save.isPending || Object.values(uploading).some(Boolean);
  const update = (index: number, patch: Partial<ToLetBannerSlide>) =>
    setDraft(
      slides.map((slide, i) => (i === index ? { ...slide, ...patch } : slide)),
    );
  const swap = (from: number, to: number) => {
    const next = [...slides];
    [next[from], next[to]] = [next[to], next[from]];
    setDraft(next);
  };

  if (query.isPending) return <p role="status">Loading banner…</p>;
  if (query.isError)
    return (
      <div role="alert" className="space-y-3">
        <p>The banner could not be loaded.</p>
        <Button onClick={() => query.refetch()}>Retry</Button>
      </div>
    );

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        const parsed = toLetBannerSchema.safeParse({ slides });
        if (!parsed.success) {
          setError(parsed.error.issues[0]?.message ?? "Check slide details");
          return;
        }
        setError("");
        save.mutate({ page, slides: parsed.data.slides });
      }}
    >
      {slides.map((slide, index) => {
        const builtIn = slide.imageUrl.startsWith("/");
        return (
          <fieldset
            key={index}
            disabled={busy}
            className="space-y-4 rounded-xl border bg-card p-5"
          >
            <legend className="px-2 font-semibold">Slide {index + 1}</legend>
            {builtIn && (
              <div>
                <div className="relative aspect-video overflow-hidden rounded-lg">
                  <Image
                    src={slide.imageUrl}
                    alt="Current banner"
                    fill
                    sizes="(max-width: 768px) 100vw, 800px"
                    className="object-cover"
                  />
                </div>
                <p className="mt-2 text-sm text-muted-foreground">
                  Current picture. Upload below to replace it.
                </p>
              </div>
            )}
            <ImageUploader
              value={builtIn ? "" : slide.imageUrl}
              folder="tolet-banners"
              deleteOnRemove={false}
              maxSizeMB={5}
              onChange={(imageUrl) => update(index, { imageUrl })}
              onUploadStateChange={(value) =>
                setUploading((previous) => ({ ...previous, [index]: value }))
              }
            />
            <div className="space-y-2">
              <Label htmlFor={`${id}-title-${index}`}>Title</Label>
              <Input
                id={`${id}-title-${index}`}
                required
                maxLength={150}
                value={slide.title}
                onChange={(e) => update(index, { title: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${id}-link-${index}`}>Link (optional)</Label>
              <Input
                id={`${id}-link-${index}`}
                maxLength={2000}
                placeholder="/products or https://example.com"
                value={slide.link}
                onChange={(e) => update(index, { link: e.target.value })}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={index === 0}
                onClick={() => swap(index, index - 1)}
              >
                Move up
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={index === slides.length - 1}
                onClick={() => swap(index, index + 1)}
              >
                Move down
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={slides.length === 1}
                onClick={() => setDraft(slides.filter((_, i) => i !== index))}
              >
                Remove slide
              </Button>
            </div>
          </fieldset>
        );
      })}
      {(error || save.isError) && (
        <p role="alert" className="text-sm text-destructive">
          {error || save.error?.message}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>
          {save.isPending ? "Publishing…" : "Save & publish"}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={slides.length >= 10 || busy}
          onClick={() =>
            setDraft([...slides, { title: "", imageUrl: "", link: "" }])
          }
        >
          Add slide
        </Button>
      </div>
    </form>
  );
}
