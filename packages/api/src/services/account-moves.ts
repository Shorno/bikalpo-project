import { normalizeAccountName } from "./finance-account-groups";

/** One entry on one account. */
export type BookedMove = {
  accountId: number;
  description: string | null;
  /** The same for every account of one ledger row; null for a journal. */
  entry: string | null;
  signedAmount: number;
};

type Account = {
  balance: number;
  balanceSheetLine: string | null;
  id: number;
  name: string;
};

const round = (value: number) => Math.round(value * 100) / 100;

export function dayAfter(date: string) {
  const day = new Date(`${date}T00:00:00.000Z`);
  day.setUTCDate(day.getUTCDate() + 1);
  return day.toISOString().slice(0, 10);
}

/**
 * Daybook > Loan Received and Fixed Asset write one row, on the cash side.
 * Its text names the loans or the assets: "Loans: City Bank Loan (shop)" and
 * "Assets: Freezer (Equipment)".
 */
const ONE_SIDED = [
  {
    line: "loan_payable",
    names: (text: string, name: string) => text.includes(`${name} (`),
    start: "loan received |",
  },
  {
    line: "fixed_assets",
    names: (text: string, name: string) => text.includes(`(${name})`),
    start: "fixed asset purchase |",
  },
];

function otherSide(move: BookedMove, accounts: Account[]) {
  const text = normalizeAccountName(move.description ?? "");
  const kind = ONE_SIDED.find((item) => text.startsWith(item.start));
  if (!kind) return [];
  const named = accounts.filter(
    (account) =>
      account.balanceSheetLine === kind.line &&
      kind.names(text, normalizeAccountName(account.name)),
  );
  const held = named.reduce((sum, row) => sum + Math.abs(row.balance), 0);
  // The row has one amount for all of them, so each gets its share of it.
  return named.map((account) => ({
    accountId: account.id,
    amount:
      Math.abs(move.signedAmount) *
      (held > 0 ? Math.abs(account.balance) / held : 1 / named.length),
  }));
}

/** What these entries together added to each account. */
export function movedPerAccount(moves: BookedMove[], accounts: Account[]) {
  const moved = new Map<number, number>();
  const add = (id: number, amount: number) =>
    moved.set(id, (moved.get(id) ?? 0) + amount);
  const seen = new Set<string>();
  for (const move of moves) {
    add(move.accountId, move.signedAmount);
    if (move.entry === null || seen.has(move.entry)) continue;
    seen.add(move.entry);
    for (const side of otherSide(move, accounts)) {
      add(side.accountId, side.amount);
    }
  }
  return new Map([...moved].map(([id, amount]) => [id, round(amount)]));
}
