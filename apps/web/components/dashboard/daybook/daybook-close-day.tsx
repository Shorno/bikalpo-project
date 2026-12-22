"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { CircleCheckIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  clockTime,
  taka,
} from "@/components/dashboard/daybook/daybook-notifications";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";

export const signedTaka = (value: number) =>
  `${value > 0 ? "+" : value < 0 ? "−" : ""}${taka(Math.abs(value))}`;

function CashLine({
  label,
  value,
  warn,
}: {
  label: string;
  value: string;
  warn?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span
        className={cn("font-medium tabular-nums", warn && "text-amber-700")}
      >
        {value}
      </span>
    </div>
  );
}

/** Cash Check and Close Day (client Daybook.pdf, 2026-12-22). */
export function DaybookCloseDay({
  onClosed,
  systemCash,
  warnings,
}: {
  onClosed: () => void;
  systemCash: number | undefined;
  /** Work still waiting. It warns, it doesn't stop the close. */
  warnings: string[];
}) {
  const [counted, setCounted] = useState("");
  const [confirming, setConfirming] = useState(false);
  const closed = useQuery(orpc.daybook.getDayClose.queryOptions({ retry: 1 }));
  const closeDay = useMutation(
    orpc.daybook.closeDay.mutationOptions({
      onError: (error) => {
        setConfirming(false);
        toast.error(error.message);
        onClosed();
      },
      onSuccess: () => {
        setConfirming(false);
        setCounted("");
        toast.success("Day closed");
        onClosed();
      },
    }),
  );

  if (closed.data) {
    return (
      <div className="px-4 py-2">
        <CashLine label="System cash" value={taka(closed.data.systemCash)} />
        <CashLine label="Physical cash" value={taka(closed.data.countedCash)} />
        <CashLine
          label="Difference"
          value={signedTaka(closed.data.difference)}
          warn={closed.data.difference !== 0}
        />
        <p className="flex items-center gap-2 border-t py-3 font-medium text-sm">
          <CircleCheckIcon className="size-4 shrink-0 text-emerald-700" />
          Day closed at {clockTime(closed.data.closedAt)}
          {closed.data.closedBy ? ` by ${closed.data.closedBy}` : ""}.
        </p>
      </div>
    );
  }

  const text = counted.replace(/,/g, "").trim();
  const amount = Number(text);
  const valid = text !== "" && Number.isFinite(amount) && amount >= 0;
  const difference =
    valid && systemCash !== undefined
      ? Math.round((amount - systemCash) * 100) / 100
      : null;

  return (
    <div className="px-4 py-2">
      <div className="border-b pt-2 pb-3">
        <p className="text-muted-foreground text-sm">System cash</p>
        <p className="mt-0.5 font-semibold text-2xl tabular-nums">
          {systemCash === undefined ? "–" : taka(systemCash)}
        </p>
      </div>
      <div className="flex items-center justify-between gap-3 pt-3 pb-1 text-sm">
        <label className="text-muted-foreground" htmlFor="daybook-counted-cash">
          Physical cash
        </label>
        <Input
          autoComplete="off"
          className="h-10 w-36 text-right tabular-nums"
          id="daybook-counted-cash"
          inputMode="decimal"
          onChange={(event) => setCounted(event.target.value)}
          placeholder="Counted cash"
          value={counted}
        />
      </div>
      <CashLine
        label="Difference"
        value={difference === null ? "–" : signedTaka(difference)}
        warn={Boolean(difference)}
      />
      <div className="py-3">
        <Button
          className="h-11 w-full"
          disabled={difference === null || !closed.isSuccess}
          onClick={() => setConfirming(true)}
        >
          Close Day
        </Button>
        {closed.isError && (
          <p className="mt-2 text-destructive text-sm">
            Could not check if today is closed. Refresh and try again.
          </p>
        )}
      </div>

      <AlertDialog onOpenChange={setConfirming} open={confirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Close today?</AlertDialogTitle>
            <AlertDialogDescription>
              {difference
                ? `Cash is ${taka(Math.abs(difference))} ${difference < 0 ? "short" : "over"}. This is saved under Other Expenses, Discrepancy, and Cash on Hand becomes ${taka(amount)}.`
                : "The counted cash matches the system."}{" "}
              A day can be closed once.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {warnings.length > 0 && (
            <p className="text-amber-700 text-sm">
              Still waiting: {warnings.join(", ")}.
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Go back</AlertDialogCancel>
            <AlertDialogAction
              disabled={closeDay.isPending}
              onClick={(event) => {
                event.preventDefault();
                if (systemCash === undefined) return;
                closeDay.mutate({
                  countedCash: Math.round(amount * 100) / 100,
                  expectedSystemCash: systemCash,
                });
              }}
            >
              {closeDay.isPending ? "Closing…" : "Close Day"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
