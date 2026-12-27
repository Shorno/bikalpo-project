import { db } from "@bikalpo-project/db";
import type {
  AccountingAccountType,
  AccountingOwnerType,
} from "@bikalpo-project/db/accounting";
import {
  financeAccount,
  financeCategory,
  journalEntry,
  journalLine,
} from "@bikalpo-project/db/schema";
import { and, asc, eq, gte, isNull, or } from "drizzle-orm";

import { type BookedMove, dayAfter, movedPerAccount } from "./account-moves";
import {
  groupFinanceAccounts,
  isPosLedgerMirror,
  normalizeAccountName,
  pickPrimaryPayment,
  resolveLedgerRowTargets,
} from "./finance-account-groups";
import {
  formerNameCode,
  heldPayments,
  withOtherNames,
} from "./finance-account-tree";

type Owner = { ownerId: string; ownerType: AccountingOwnerType };

const money = (value: string | number | null | undefined) =>
  Number(value ?? 0) || 0;

/** What an entry adds to an account's balance; minus when it takes off. */
export function signedLedgerAmount(input: {
  accountType?: AccountingAccountType;
  amount: number;
  direction: "credit" | "debit";
  isPaymentAccount?: boolean;
  normalBalance?: "credit" | "debit";
}) {
  if (input.isPaymentAccount) {
    return input.direction === "credit" ? input.amount : -input.amount;
  }

  const normalBalance =
    input.normalBalance ??
    (input.accountType === "liability" ||
    input.accountType === "equity" ||
    input.accountType === "income"
      ? "credit"
      : "debit");

  return input.direction === normalBalance ? input.amount : -input.amount;
}

/** Payment accounts by name; the main one when several share a name. */
export function paymentIdByNameLookup<
  T extends {
    code: string;
    currentBalance: string;
    financeAccountId: number;
    id: number;
    isDefault: boolean;
    name: string;
  },
>(paymentAccounts: T[]) {
  const byName = (name: string) =>
    pickPrimaryPayment(
      paymentAccounts.filter(
        (account) =>
          normalizeAccountName(account.name) === normalizeAccountName(name),
      ),
    )?.id;
  // An older entry can name the account as it was called then.
  return (name: string) =>
    byName(name) ??
    paymentAccounts.find((account) => account.code === formerNameCode(name))
      ?.id;
}

/**
 * An owner's accounts, one per name, and every entry on them since a date.
 * The General Ledger lists these entries and the Balance Sheet takes them off
 * today's balances, so both show the same balance for the same day.
 */
export async function accountEntries(
  { ownerId, ownerType }: Owner,
  since: { at: Date; date: string },
) {
  const [accountRows, paymentRows, ledgerRows, journalRows] = await Promise.all(
    [
      db
        .select({
          accountType: financeAccount.accountType,
          balanceSheetLine: financeAccount.balanceSheetLine,
          categoryName: financeCategory.name,
          code: financeAccount.code,
          currentBalance: financeAccount.currentBalance,
          id: financeAccount.id,
          isPaymentAccount: financeAccount.isPaymentAccount,
          name: financeAccount.name,
          normalBalance: financeAccount.normalBalance,
          ownerId: financeAccount.ownerId,
          parentAccountId: financeAccount.parentAccountId,
          sortOrder: financeAccount.sortOrder,
        })
        .from(financeAccount)
        .innerJoin(
          financeCategory,
          eq(financeAccount.categoryId, financeCategory.id),
        )
        .where(
          and(
            // Shared accounts too: cash and bank entries are posted there.
            // Entries themselves are always read by this owner only.
            or(
              and(
                isNull(financeAccount.ownerId),
                isNull(financeAccount.ownerType),
              ),
              and(
                eq(financeAccount.ownerId, ownerId),
                eq(financeAccount.ownerType, ownerType),
              ),
            ),
            or(
              eq(financeAccount.isActive, true),
              eq(financeAccount.ownerId, ownerId),
            ),
          ),
        ),
      db.query.financePaymentAccount.findMany({
        where: (table, { and: andFn, eq: eqFn }) =>
          andFn(eqFn(table.ownerId, ownerId), eqFn(table.ownerType, ownerType)),
      }),
      db.query.financialLedger.findMany({
        where: (table, { and: andFn, eq: eqFn, gte: gteFn }) =>
          andFn(
            eqFn(table.ownerId, ownerId),
            eqFn(table.ownerType, ownerType),
            gteFn(table.createdAt, since.at),
          ),
        orderBy: (table, { asc: ascFn }) => [
          ascFn(table.createdAt),
          ascFn(table.id),
        ],
      }),
      db
        .select({
          accountId: journalLine.financeAccountId,
          credit: journalLine.credit,
          debit: journalLine.debit,
          entryId: journalEntry.id,
          lineId: journalLine.id,
          memo: journalLine.memo,
          sourceId: journalEntry.sourceId,
          sourceType: journalEntry.sourceType,
          transactionDate: journalEntry.transactionDate,
          transactionType: journalEntry.transactionType,
        })
        .from(journalLine)
        .innerJoin(
          journalEntry,
          eq(journalLine.journalEntryId, journalEntry.id),
        )
        .where(
          and(
            eq(journalEntry.ownerId, ownerId),
            eq(journalEntry.ownerType, ownerType),
            eq(journalEntry.status, "posted"),
            gte(journalEntry.transactionDate, since.date),
          ),
        )
        .orderBy(
          asc(journalEntry.transactionDate),
          asc(journalEntry.id),
          asc(journalLine.lineOrder),
        ),
    ],
  );

  const paymentById = new Map(paymentRows.map((row) => [row.id, row]));
  const paymentIdByName = paymentIdByNameLookup(paymentRows);
  const namedAccountById = new Map(
    accountRows.map((account) => [
      account.id,
      withOtherNames(account, paymentRows),
    ]),
  );
  // One entry per account name; entries on the shared account and on an
  // old copy of it land in the same history (item 21).
  const groups = groupFinanceAccounts(
    accountRows,
    heldPayments(paymentRows, accountRows),
  );
  const groupByAccountId = new Map(
    groups.flatMap((group) =>
      group.memberIds.map((id) => [id, group] as const),
    ),
  );
  type Group = (typeof groups)[number];

  const ledgerMoves = ledgerRows.flatMap((row) => {
    // The same POS sale is in the journal rows.
    if (isPosLedgerMirror(row)) return [];
    const targets = resolveLedgerRowTargets(row, {
      accountById: (id) => namedAccountById.get(id),
      paymentById: (id) => paymentById.get(id),
      paymentIdByName,
    });
    const rowGroups = new Set(
      [
        ...targets.financeAccountIds,
        ...targets.paymentAccountIds.map(
          (id) => paymentById.get(id)?.financeAccountId,
        ),
      ].map((id) => (id === undefined ? undefined : groupByAccountId.get(id))),
    );
    return [...rowGroups]
      .filter((group): group is Group => group !== undefined)
      .map((group) => {
        const amount = money(row.amount);
        return {
          amount,
          group,
          row,
          signedAmount: signedLedgerAmount({
            accountType: group.primary.accountType,
            amount,
            direction: row.direction,
            isPaymentAccount: group.primary.isPaymentAccount,
            normalBalance: group.primary.normalBalance,
          }),
        };
      });
  });

  const journalMoves = journalRows.flatMap((row) => {
    const group = groupByAccountId.get(row.accountId);
    const debit = money(row.debit);
    const direction: "credit" | "debit" = debit > 0 ? "debit" : "credit";
    const amount = debit > 0 ? debit : money(row.credit);
    if (!group || amount <= 0) return [];
    return [
      {
        amount,
        direction,
        group,
        row,
        signedAmount: signedLedgerAmount({
          accountType: group.primary.accountType,
          amount,
          direction,
          // Journals are double entry: a debit adds to cash and bank.
          normalBalance: group.primary.normalBalance,
        }),
      },
    ];
  });

  return { groupByAccountId, groups, journalMoves, journalRows, ledgerMoves };
}

/**
 * What to take off today's balances to have them as they were at the end of
 * `date`. Entries can be made for an earlier day, so the balances are worked
 * back from today instead of being kept per day.
 */
export async function movedSince(owner: Owner, date: string) {
  const { groups, journalMoves, ledgerMoves } = await accountEntries(owner, {
    at: new Date(`${dayAfter(date)}T00:00:00.000+06:00`),
    date: dayAfter(date),
  });
  const moves: BookedMove[] = [...ledgerMoves, ...journalMoves].map(
    ({ group, row, signedAmount }) => ({
      accountId: group.primary.id,
      description: "description" in row ? row.description : null,
      entry: "description" in row ? `ledger:${row.id}` : null,
      signedAmount,
    }),
  );
  const moved = movedPerAccount(
    moves,
    groups.map((group) => ({
      balance: group.balance,
      balanceSheetLine: group.primary.balanceSheetLine,
      id: group.primary.id,
      name: group.name,
    })),
  );

  const byAccount = new Map<number, number>();
  const byPayment = new Map<number, number>();
  for (const group of groups) {
    const amount = moved.get(group.primary.id);
    if (!amount) continue;
    const payment = pickPrimaryPayment(
      group.payments.filter((row) => row.isActive),
    );
    // Cash and bank balances are kept on the payment account.
    if (payment) byPayment.set(payment.id, amount);
    else byAccount.set(group.primary.id, amount);
  }
  return { byAccount, byPayment };
}
