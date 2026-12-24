"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { DaybookExpenseScope } from "@/components/dashboard/daybook/daybook-expense-ledger";
import { taka } from "@/components/dashboard/daybook/daybook-notifications";
import {
  type MoneyMethod,
  startingAccountId,
} from "@/components/features/finance/payment-account-picker";
import { orpc } from "@/utils/orpc";

export type PaymentKind = MoneyMethod;

/** Today on this device, as "yyyy-MM-dd". */
export function todayValue(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function newLineId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

const BANGLA_DIGITS = "০১২৩৪৫৬৭৮৯";

/** "1,200" and "১,২০০" are 1200; NaN when it is not a number. */
function readNumber(value: string) {
  const plain = value
    .replace(/[০-৯]/g, (digit) => String(BANGLA_DIGITS.indexOf(digit)))
    .replace(/[,\s]/g, "");
  return /^(\d+\.?\d*|\.\d+)$/.test(plain) ? Number(plain) : Number.NaN;
}

/** What was typed as an amount; 0 when it is empty or not a number. */
export function toAmount(value: string) {
  return readNumber(value) || 0;
}

/** Something was typed, but it can't be read as an amount. */
export function isBadAmount(value: string) {
  return value.trim() !== "" && Number.isNaN(readNumber(value));
}

export function sumAmounts<Line>(lines: Line[], pick: (line: Line) => string) {
  return lines.reduce((sum, line) => sum + toAmount(pick(line)), 0);
}

export type DaybookMessage = {
  /** The field that has to be corrected; none when it is about the entry. */
  fieldId?: string;
  text: string;
  tone: "error" | "success";
};

/** The message of a window: under a field, or above the buttons. */
export function useDaybookMessage() {
  const [message, setMessage] = useState<DaybookMessage | null>(null);

  return {
    clear: () => setMessage(null),
    errorOf: (fieldId: string) =>
      message?.fieldId === fieldId ? message.text : undefined,
    /** Shows what is wrong and moves the cursor to the field. */
    fail: (text: string, fieldId?: string) => {
      setMessage({ fieldId, text, tone: "error" });
      if (fieldId) document.getElementById(fieldId)?.focus();
    },
    failFrom: (error: unknown, fallback: string) =>
      setMessage({
        text:
          error instanceof Error && error.message ? error.message : fallback,
        tone: "error",
      }),
    message,
    succeed: (text: string) => setMessage({ text, tone: "success" }),
  };
}

/**
 * The payment method of an entry and its cash, bank or mobile account. Money
 * that comes in needs one bank, so the banks' total is not offered for it.
 */
export function useDaybookPaymentAccount(flow: "in" | "out") {
  const query = useQuery(
    orpc.finance.getPaymentAccounts.queryOptions({ input: {} }),
  );
  const [kind, setKind] = useState<PaymentKind>("cash");
  const [chosenId, setChosenId] = useState("");
  const all = (query.data?.paymentAccounts ?? []).filter(
    (option) => flow === "out" || !option.isParent,
  );
  const accounts = all.filter((option) => option.type === kind);
  const accountId = chosenId || startingAccountId(accounts, kind);

  return {
    account: accounts.find((option) => option.id === accountId),
    accounts,
    failed: query.isError,
    hasKind: (method: PaymentKind) =>
      all.some((option) => option.type === method),
    kind,
    loading: query.isPending,
    pick: setChosenId,
    pickKind: (method: PaymentKind) => {
      setKind(method);
      setChosenId("");
    },
    reset: () => {
      setKind("cash");
      setChosenId("");
    },
  };
}

/** Why an account can't pay this amount, or null when it can. */
export function balanceProblem(
  account: { balance: number; name: string },
  total: number,
) {
  return account.balance < total
    ? `${account.name} has only ${taka(account.balance)}.`
    : null;
}

export type DaybookPaymentAccountChoice = ReturnType<
  typeof useDaybookPaymentAccount
>;

/** Reloads everything an entry can change: accounts, reports, the Daybook. */
export function useDaybookRefresh() {
  const queryClient = useQueryClient();

  return () => {
    for (const queryKey of [
      orpc.finance.key(),
      orpc.balanceSheet.key(),
      orpc.profitLoss.key(),
      orpc.expense.key(),
      orpc.daybook.key(),
      ["shopOwner", "suppliers"],
      ["shopOwner", "supplierStats"],
      ["warehouse", "suppliers"],
      ["warehouse", "supplierStats"],
    ]) {
      void queryClient.invalidateQueries({ queryKey });
    }
  };
}

/** The business's own customers: the shop's book, or the wholesaler's. */
export function useDaybookCustomers(scope: DaybookExpenseScope) {
  const shop = useQuery(
    orpc.retailerPos.searchCustomers.queryOptions({
      enabled: scope === "retailer",
      input: { search: undefined },
    }),
  );
  const warehouse = useQuery(
    orpc.wholesalerPos.searchCustomers.queryOptions({
      enabled: scope === "warehouse",
      input: { search: undefined },
    }),
  );
  const customers =
    scope === "warehouse" ? warehouse.data?.customers : shop.data?.customers;

  return (customers ?? []).map((customer) => ({
    company: customer.address,
    currentPayable: 0,
    id: customer.key,
    name: customer.name,
    phone: customer.phone,
  }));
}
