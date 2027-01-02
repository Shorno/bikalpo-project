"use client";

import { BrowserMultiFormatReader } from "@zxing/browser";
import { useEffect, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/** Reads one QR or barcode with the phone's or computer's camera. */
export function SellerScanDialog({
  onScan,
  onClose,
}: {
  onScan: (text: string) => void;
  onClose: () => void;
}) {
  // State, not a ref: the dialog puts the video on the page a moment later.
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const report = useRef(onScan);
  report.current = onScan;

  useEffect(() => {
    if (!video) return;
    let closed = false;
    let stop: (() => void) | undefined;
    const start = async () => {
      try {
        const controls =
          await new BrowserMultiFormatReader().decodeFromConstraints(
            { video: { facingMode: { ideal: "environment" } } },
            video,
            (result, _, reading) => {
              if (!result || closed) return;
              closed = true;
              reading.stop();
              report.current(result.getText());
            },
          );
        stop = () => controls.stop();
        // Closed while the camera was still starting.
        if (closed) controls.stop();
      } catch {
        if (!closed) {
          setError(
            "The camera could not be opened. Allow it in your browser, or type the Seller ID.",
          );
        }
      }
    };
    void start();
    return () => {
      closed = true;
      stop?.();
    };
  }, [video]);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Scan Seller ID</DialogTitle>
          <DialogDescription className="sr-only">
            Hold the seller's QR or barcode in front of the camera.
          </DialogDescription>
        </DialogHeader>
        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
        <video
          ref={setVideo}
          className={
            error ? "hidden" : "aspect-square w-full rounded-lg bg-muted object-cover"
          }
          muted
          playsInline
        />
      </DialogContent>
    </Dialog>
  );
}
