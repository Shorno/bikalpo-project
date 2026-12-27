import assert from "node:assert/strict";
import { test } from "node:test";

// The General Ledger cuts its days by the server's clock, which has to be on
// Bangladesh time. `bun test` uses UTC.
process.env.TZ = "Asia/Dhaka";

type ProcedureLike = {
  "~orpc": {
    handler(args: { context: unknown; input: unknown }): Promise<unknown>;
  };
};
type Sheet = {
  sections: Array<{ total: string }>;
  summary: Record<"cashAndBank" | "payable" | "receivable", string>;
};
type Ledger = {
  accounts: Array<{ balance: string; category: string; name: string }>;
};

const DAYS = ["2026-11-30", "2026-12-23", "2026-12-24", "2026-12-26"];

/** Reads the database it is pointed at and changes nothing. */
test(
  "On any day the Balance Sheet has the General Ledger's balances",
  { skip: process.env.BALANCE_SHEET_DATES_DB_TEST !== "1", timeout: 60_000 },
  async () => {
    const [{ db }, { user }, { inArray }, sheets, finance] = await Promise.all([
      import("@bikalpo-project/db"),
      import("@bikalpo-project/db/schema"),
      import("drizzle-orm"),
      import("../routers/balance-sheet"),
      import("../routers/finance"),
    ]);
    const owners = await db
      .select({ id: user.id, role: user.role })
      .from(user)
      .where(inArray(user.role, ["shop_owner", "warehouse"]));
    const call = <T>(procedure: unknown, session: object, input: object) =>
      (procedure as ProcedureLike)["~orpc"].handler({
        context: { session: { user: session } },
        input,
      }) as Promise<T>;

    let compared = 0;
    for (const owner of owners) {
      for (const day of DAYS) {
        const [sheet, ledger] = await Promise.all([
          call<Sheet>(sheets.balanceSheetRouter.getBalanceSheet, owner, {
            endDate: day,
            reportType: "accrual",
            startDate: "2026-01-01",
            year: 2026,
          }),
          call<Ledger>(finance.financeRouter.getGeneralLedger, owner, {
            endDate: day,
            includeZeroBalance: false,
            startDate: "2026-01-01",
          }),
        ]);
        const total = (test: (row: Ledger["accounts"][number]) => boolean) =>
          ledger.accounts
            .filter(test)
            .reduce((sum, row) => sum + Number(row.balance), 0)
            .toFixed(2);
        assert.deepEqual(
          [
            sheet.summary.cashAndBank,
            sheet.summary.receivable,
            sheet.summary.payable,
          ],
          [
            total((row) => ["Cash", "Cash and Bank"].includes(row.category)),
            total((row) => row.category === "Accounts Receivable"),
            total((row) => row.category === "Accounts Payable"),
          ],
          `${owner.id} ${day}`,
        );
        const [assets, liabilities, equity] = sheet.sections.map((row) =>
          Number(row.total),
        );
        assert.equal(
          (assets ?? 0).toFixed(2),
          ((liabilities ?? 0) + (equity ?? 0)).toFixed(2),
        );
        if (Number(sheet.summary.cashAndBank) !== 0) compared += 1;
      }
    }
    assert.ok(compared > 0);
    console.log(`${owners.length} owners, ${compared} days with money`);
  },
);
