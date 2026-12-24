import {
  ACCOUNTING_POSTING_RULES,
  type AccountingAccountType,
  type AccountingNormalBalance,
  type BalanceSheetLine,
  type ProfitAndLossLine,
} from "./accounting";

export type DefaultFinanceCategorySeed = {
  accountType: AccountingAccountType;
  code: string;
  description: string;
  name: string;
  sortOrder: number;
};

export type DefaultFinanceAccountSeed = {
  accountType: AccountingAccountType;
  balanceSheetLine?: BalanceSheetLine;
  categoryCode: string;
  code: string;
  description: string;
  /** false: used by postings only, listed once an owner has entries on it. */
  isListed: boolean;
  isPaymentAccount: boolean;
  name: string;
  normalBalance: AccountingNormalBalance;
  openingBalance: string;
  /** The account that shows the total of this one and its siblings. */
  parentCode?: string;
  profitAndLossLine?: ProfitAndLossLine;
  sortOrder: number;
};

/**
 * The client's own list (Finance.pdf part 7, 2026-12-24): 110 accounts, with
 * every bank under "Bank Account" and every mobile banking account under
 * "Mobile Banking (MFS)". Defaults that left the list are switched off by the
 * seed; an owner who has entries on one keeps it.
 */
export const DEFAULT_FINANCE_CATEGORY_SEEDS: DefaultFinanceCategorySeed[] = [
  {
    accountType: "asset",
    code: "asset-cash",
    description: "Cash kept by the business.",
    name: "Cash",
    sortOrder: 5,
  },
  {
    accountType: "asset",
    code: "asset-cash-bank",
    description: "Money kept in banks and mobile banking.",
    name: "Cash and Bank",
    sortOrder: 10,
  },
  {
    accountType: "asset",
    code: "asset-accounts-receivable",
    description: "Customer balances expected to be collected.",
    name: "Accounts Receivable",
    sortOrder: 20,
  },
  {
    accountType: "asset",
    code: "asset-inventory",
    description: "Product stock value held for sale.",
    name: "Inventory",
    sortOrder: 30,
  },
  {
    accountType: "asset",
    code: "asset-current",
    description: "Other short-term assets.",
    name: "Current Assets",
    sortOrder: 40,
  },
  {
    accountType: "asset",
    code: "asset-fixed",
    description: "Long-term business assets.",
    name: "Fixed Assets",
    sortOrder: 50,
  },
  {
    accountType: "liability",
    code: "liability-loan-payable",
    description: "Money borrowed for the business.",
    name: "Business Loan",
    sortOrder: 100,
  },
  {
    accountType: "liability",
    code: "liability-accounts-payable",
    description: "Supplier balances waiting to be paid.",
    name: "Accounts Payable",
    sortOrder: 110,
  },
  {
    accountType: "liability",
    code: "liability-tax-payable",
    description: "Taxes waiting to be paid.",
    name: "Tax Payable",
    sortOrder: 120,
  },
  {
    accountType: "equity",
    code: "equity-owner",
    description: "Money the owner put into the business.",
    name: "Capital",
    sortOrder: 200,
  },
  {
    accountType: "equity",
    code: "equity-retained-earnings",
    description: "Profit kept inside the business.",
    name: "Retained Earnings",
    sortOrder: 210,
  },
  {
    accountType: "equity",
    code: "equity-drawings",
    description: "Money the owner took out.",
    name: "Drawings",
    sortOrder: 220,
  },
  {
    accountType: "income",
    code: "income-product",
    description: "Income from product sales.",
    name: "Sales Income",
    sortOrder: 300,
  },
  {
    accountType: "income",
    code: "income-service",
    description: "Income from services.",
    name: "Service Income",
    sortOrder: 310,
  },
  {
    accountType: "income",
    code: "income-other",
    description: "Income outside product sales.",
    name: "Other Income",
    sortOrder: 320,
  },
  {
    accountType: "cogs",
    code: "cogs-product",
    description: "Cost of the products sold.",
    name: "Purchase Cost",
    sortOrder: 400,
  },
  {
    accountType: "cogs",
    code: "cogs-freight",
    description: "Cost of bringing products in.",
    name: "Freight",
    sortOrder: 410,
  },
  {
    accountType: "cogs",
    code: "cogs-manufacturing",
    description: "Cost of making products.",
    name: "Manufacturing",
    sortOrder: 420,
  },
  {
    accountType: "expense",
    code: "expense-salary",
    description: "Staff pay.",
    name: "Salary",
    sortOrder: 500,
  },
  {
    accountType: "expense",
    code: "expense-rent",
    description: "Rent of the business premises.",
    name: "Rent",
    sortOrder: 510,
  },
  {
    accountType: "expense",
    code: "expense-utility-bills",
    description: "Electricity, gas and water.",
    name: "Utility Bills",
    sortOrder: 520,
  },
  {
    accountType: "expense",
    code: "expense-office",
    description: "Costs of running the office.",
    name: "Office Expense",
    sortOrder: 530,
  },
  {
    accountType: "expense",
    code: "expense-transport-delivery",
    description: "Courier and delivery costs.",
    name: "Transport & Delivery",
    sortOrder: 540,
  },
  {
    accountType: "expense",
    code: "expense-marketing",
    description: "Advertising and promotion.",
    name: "Marketing",
    sortOrder: 550,
  },
  {
    accountType: "expense",
    code: "expense-maintenance",
    description: "Repairs.",
    name: "Maintenance",
    sortOrder: 560,
  },
  {
    accountType: "expense",
    code: "expense-bank-charges",
    description: "Bank fees and interest.",
    name: "Bank Charges",
    sortOrder: 570,
  },
  {
    accountType: "expense",
    code: "expense-general",
    description: "Everyday costs that fit no other group.",
    name: "General Expense",
    sortOrder: 580,
  },
  {
    accountType: "expense",
    code: "expense-depreciation",
    description: "Value lost by equipment and furniture.",
    name: "Depreciation",
    sortOrder: 590,
  },
];

/** The account whose balance is the total of every bank. */
export const BANK_PARENT_CODE = "1002-bank-account";
/** The account whose balance is the total of every mobile banking account. */
export const MOBILE_BANKING_PARENT_CODE = "1010-online-banking";

/** Names these defaults had before; entries written then still say them. */
export const FORMER_ACCOUNT_NAMES: Record<string, string> = {
  "1005-islami-bank": "Islami Bank",
  "1010-online-banking": "Online Banking",
  "6801-discrepancy": "Discrepancy",
};

// [code, name] in the client's order; the first codes are the older ones.
const BANKS = [
  ["bank-ab-bank", "AB Bank"],
  ["bank-agrani-bank", "Agrani Bank"],
  ["bank-al-arafah-islami-bank", "Al-Arafah Islami Bank"],
  ["bank-bangladesh-commerce-bank", "Bangladesh Commerce Bank"],
  ["bank-bangladesh-development-bank", "Bangladesh Development Bank (BDBL)"],
  ["bank-bangladesh-krishi-bank", "Bangladesh Krishi Bank"],
  ["bank-bank-al-falah", "Bank Al-Falah"],
  ["bank-bank-asia", "Bank Asia"],
  ["bank-basic-bank", "BASIC Bank"],
  ["bank-bengal-commercial-bank", "Bengal Commercial Bank"],
  ["1004-brac-bank", "BRAC Bank"],
  ["bank-citibank-n-a", "Citibank N.A."],
  ["bank-citizens-bank", "Citizens Bank"],
  ["1006-city-bank", "City Bank"],
  ["bank-commercial-bank-of-ceylon", "Commercial Bank of Ceylon"],
  ["bank-community-bank-bangladesh", "Community Bank Bangladesh"],
  ["bank-dhaka-bank", "Dhaka Bank"],
  ["1003-dutch-bangla-bank", "Dutch-Bangla Bank"],
  ["bank-eastern-bank", "Eastern Bank (EBL)"],
  ["bank-exim-bank", "EXIM Bank"],
  ["bank-first-security-islami-bank", "First Security Islami Bank"],
  ["bank-global-islami-bank", "Global Islami Bank"],
  ["bank-habib-bank", "Habib Bank"],
  ["bank-hsbc-bangladesh", "HSBC Bangladesh"],
  ["bank-icb-islamic-bank", "ICB Islamic Bank"],
  ["bank-ific-bank", "IFIC Bank"],
  ["1005-islami-bank", "Islami Bank Bangladesh"],
  ["bank-jamuna-bank", "Jamuna Bank"],
  ["bank-janata-bank", "Janata Bank"],
  ["bank-meghna-bank", "Meghna Bank"],
  ["bank-mercantile-bank", "Mercantile Bank"],
  ["bank-midland-bank", "Midland Bank"],
  ["bank-modhumoti-bank", "Modhumoti Bank"],
  ["bank-mutual-trust-bank", "Mutual Trust Bank (MTB)"],
  ["bank-national-bank", "National Bank"],
  ["bank-national-bank-of-pakistan", "National Bank of Pakistan"],
  ["bank-ncc-bank", "NCC Bank"],
  ["bank-nrb-bank", "NRB Bank"],
  ["bank-nrbc-bank", "NRBC Bank"],
  ["bank-one-bank", "ONE Bank"],
  ["bank-padma-bank", "Padma Bank"],
  ["bank-premier-bank", "Premier Bank"],
  ["bank-prime-bank", "Prime Bank"],
  ["bank-probashi-kallyan-bank", "Probashi Kallyan Bank"],
  ["bank-pubali-bank", "Pubali Bank"],
  ["bank-rajshahi-krishi-unnayan-bank", "Rajshahi Krishi Unnayan Bank (RAKUB)"],
  ["bank-rupali-bank", "Rupali Bank"],
  ["bank-sammilito-islami-bank", "Sammilito Islami Bank"],
  ["bank-sbac-bank", "SBAC Bank"],
  ["bank-shahjalal-islami-bank", "Shahjalal Islami Bank"],
  ["bank-shimanto-bank", "Shimanto Bank"],
  ["bank-social-islami-bank", "Social Islami Bank (SIBL)"],
  ["bank-sonali-bank", "Sonali Bank"],
  ["bank-southeast-bank", "Southeast Bank"],
  ["bank-standard-bank", "Standard Bank"],
  ["bank-standard-chartered-bank", "Standard Chartered Bank"],
  ["bank-state-bank-of-india", "State Bank of India"],
  ["bank-trust-bank", "Trust Bank"],
  ["bank-union-bank", "Union Bank"],
  ["bank-united-commercial-bank", "United Commercial Bank (UCB)"],
  ["bank-uttara-bank", "Uttara Bank"],
  ["bank-woori-bank", "Woori Bank"],
] as const;

const MOBILE_BANKING = [
  ["1007-bkash-merchant", "bKash Merchant"],
  ["1008-nagad-merchant", "Nagad Merchant"],
  ["1009-rocket-merchant", "Rocket Merchant"],
  ["1011-upay-merchant", "Upay Merchant"],
] as const;

type SeedInput = Pick<
  DefaultFinanceAccountSeed,
  "categoryCode" | "code" | "name"
> &
  Partial<DefaultFinanceAccountSeed>;

/** Accounts of one kind, numbered in the order they are written. */
function seeds(
  shared: Pick<DefaultFinanceAccountSeed, "accountType" | "sortOrder"> &
    Partial<DefaultFinanceAccountSeed>,
  accounts: SeedInput[],
): DefaultFinanceAccountSeed[] {
  const isDebit = ["asset", "cogs", "expense"].includes(shared.accountType);
  return accounts.map((account, index) => ({
    description: `${account.name}.`,
    isListed: true,
    isPaymentAccount: false,
    normalBalance: isDebit ? "debit" : "credit",
    openingBalance: "0.00",
    ...shared,
    ...account,
    sortOrder: shared.sortOrder + index,
  }));
}

export const DEFAULT_FINANCE_ACCOUNT_SEEDS: DefaultFinanceAccountSeed[] = [
  ...seeds(
    {
      accountType: "asset",
      balanceSheetLine: "cash_and_bank",
      isPaymentAccount: true,
      sortOrder: 10,
    },
    [
      {
        categoryCode: "asset-cash",
        code: "1001-cash-on-hand",
        name: "Cash on Hand",
      },
      {
        categoryCode: "asset-cash",
        code: "1002-petty-cash",
        name: "Petty Cash",
      },
    ],
  ),
  ...seeds(
    {
      accountType: "asset",
      balanceSheetLine: "cash_and_bank",
      isPaymentAccount: true,
      sortOrder: 20,
    },
    [
      {
        categoryCode: "asset-cash-bank",
        code: "1002-bank-account",
        name: "Bank Account",
        description: "Total of every bank.",
      },
    ],
  ),
  ...seeds(
    {
      accountType: "asset",
      balanceSheetLine: "cash_and_bank",
      isPaymentAccount: true,
      parentCode: BANK_PARENT_CODE,
      sortOrder: 21,
    },
    BANKS.map(([code, name]) => ({
      categoryCode: "asset-cash-bank",
      code,
      name,
    })),
  ),
  ...seeds(
    {
      accountType: "asset",
      balanceSheetLine: "cash_and_bank",
      isPaymentAccount: true,
      sortOrder: 90,
    },
    [
      {
        categoryCode: "asset-cash-bank",
        code: "1010-online-banking",
        name: "Mobile Banking (MFS)",
        description: "Total of every mobile banking account.",
      },
    ],
  ),
  ...seeds(
    {
      accountType: "asset",
      balanceSheetLine: "cash_and_bank",
      isPaymentAccount: true,
      parentCode: MOBILE_BANKING_PARENT_CODE,
      sortOrder: 91,
    },
    MOBILE_BANKING.map(([code, name]) => ({
      categoryCode: "asset-cash-bank",
      code,
      name,
    })),
  ),
  ...seeds({ accountType: "asset", sortOrder: 100 }, [
    {
      categoryCode: "asset-accounts-receivable",
      code: "1101-accounts-receivable",
      name: "Customer Receivable",
      balanceSheetLine: "accounts_receivable",
      description: "What customers still owe.",
    },
    {
      categoryCode: "asset-accounts-receivable",
      code: "1103-supplier-advance",
      name: "Supplier Advance",
      balanceSheetLine: "supplier_advance",
      description: "Paid to suppliers ahead of a bill.",
    },
    {
      categoryCode: "asset-inventory",
      code: "1003-inventory",
      name: "Product Inventory",
      balanceSheetLine: "inventory",
      description: "Value of the products in stock.",
    },
    {
      categoryCode: "asset-inventory",
      code: "1202-raw-material-inventory",
      name: "Raw Material Inventory",
      balanceSheetLine: "inventory",
    },
    {
      categoryCode: "asset-current",
      code: "1102-other-current-assets",
      name: "Other Current Assets",
      balanceSheetLine: "other_current_assets",
    },
    {
      categoryCode: "asset-current",
      code: "1104-supplier-refund-receivable",
      name: "Supplier Refund Receivable",
      balanceSheetLine: "supplier_refund_receivable",
      isListed: false,
      description: "Refunds suppliers still have to pay.",
    },
    {
      categoryCode: "asset-fixed",
      code: "1501-fixed-assets",
      name: "Office Furniture",
      balanceSheetLine: "fixed_assets",
    },
    {
      categoryCode: "asset-fixed",
      code: "1502-office-equipment",
      name: "Office Equipment",
      balanceSheetLine: "fixed_assets",
    },
  ]),
  ...seeds({ accountType: "liability", sortOrder: 200 }, [
    {
      categoryCode: "liability-loan-payable",
      code: "2501-loan-payable",
      name: "Business Loan",
      balanceSheetLine: "loan_payable",
      description: "Total of every loan.",
    },
    {
      categoryCode: "liability-accounts-payable",
      code: "2001-accounts-payable",
      name: "Supplier Payable",
      balanceSheetLine: "accounts_payable",
      description: "What is still owed to suppliers.",
    },
    {
      categoryCode: "liability-accounts-payable",
      code: "2101-customer-advance",
      name: "Customer Advance",
      balanceSheetLine: "customer_advance",
      description: "Taken from customers ahead of a sale.",
    },
    {
      categoryCode: "liability-tax-payable",
      code: "2201-vat-payable",
      name: "VAT Payable",
      balanceSheetLine: "accounts_payable",
    },
    {
      categoryCode: "liability-tax-payable",
      code: "2202-income-tax-payable",
      name: "Income Tax Payable",
      balanceSheetLine: "accounts_payable",
    },
  ]),
  ...seeds({ accountType: "equity", sortOrder: 300 }, [
    {
      categoryCode: "equity-owner",
      code: "3001-owner-capital",
      name: "Owner Capital",
      balanceSheetLine: "owner_capital",
      description: "Money the owner put into the business.",
    },
    {
      categoryCode: "equity-retained-earnings",
      code: "3002-current-year-profit",
      name: "Retained Earnings",
      balanceSheetLine: "current_year_profit",
      description: "Profit kept inside the business.",
    },
    {
      categoryCode: "equity-drawings",
      code: "3003-owner-drawings",
      name: "Owner Drawings",
      balanceSheetLine: "owner_drawings",
      normalBalance: "debit",
      description: "Money the owner took out.",
    },
  ]),
  ...seeds({ accountType: "income", sortOrder: 400 }, [
    {
      categoryCode: "income-product",
      code: "4001-product-sales",
      name: "Product Sales",
      profitAndLossLine: "product_sales",
    },
    {
      categoryCode: "income-service",
      code: "4009-service-charge",
      name: "Service Income",
      profitAndLossLine: "service_income",
    },
    {
      categoryCode: "income-other",
      code: "4002-delivery-charge-income",
      name: "Other Income (Delivery)",
      profitAndLossLine: "other_income",
    },
    {
      categoryCode: "income-other",
      code: "4015-sales-discount",
      name: "Sales Discount",
      normalBalance: "debit",
      profitAndLossLine: "other_income",
      description: "Discounts given; taken off income.",
    },
    {
      categoryCode: "income-other",
      code: "4014-miscellaneous-income",
      name: "Other Income",
      profitAndLossLine: "other_income",
    },
  ]),
  ...seeds(
    {
      accountType: "cogs",
      profitAndLossLine: "product_purchase_cost",
      sortOrder: 500,
    },
    [
      {
        categoryCode: "cogs-product",
        code: "5001-product-purchase-cost",
        name: "Product Purchase Cost",
      },
      {
        categoryCode: "cogs-product",
        code: "5002-raw-material-purchase",
        name: "Raw Material Purchase",
      },
      {
        categoryCode: "cogs-freight",
        code: "5101-freight-in",
        name: "Freight & Loading In",
      },
      {
        categoryCode: "cogs-manufacturing",
        code: "5203-direct-labor-cost",
        name: "Direct Labor Cost",
      },
    ],
  ),
  ...seeds(
    {
      accountType: "expense",
      profitAndLossLine: "operating_expenses",
      sortOrder: 600,
    },
    [
      {
        categoryCode: "expense-salary",
        code: "6001-operating-expenses",
        name: "Staff Salary",
      },
      {
        categoryCode: "expense-rent",
        code: "6203-office-rent",
        name: "Office Rent",
      },
      {
        categoryCode: "expense-utility-bills",
        code: "6301-electricity-bill",
        name: "Electricity Bill",
      },
      {
        categoryCode: "expense-utility-bills",
        code: "6302-gas-bill",
        name: "Gas & Water Bill",
      },
      {
        categoryCode: "expense-office",
        code: "6603-internet-bill",
        name: "Internet & Mobile Bill",
      },
      {
        categoryCode: "expense-transport-delivery",
        code: "6103-courier-expense",
        name: "Courier & Delivery Expense",
      },
      {
        categoryCode: "expense-marketing",
        code: "6504-promotional-expense",
        name: "Promotional & Ads",
      },
      {
        categoryCode: "expense-maintenance",
        code: "6704-building-repair",
        name: "Shop Repairs",
      },
      {
        categoryCode: "expense-bank-charges",
        code: "6401-bank-charge",
        name: "Bank Charge & Interest",
      },
      {
        categoryCode: "expense-general",
        code: "6802-cleaning-supplies",
        name: "Cleaning & Hygiene Supplies",
      },
      {
        categoryCode: "expense-general",
        code: "6803-refreshments",
        name: "Refreshments & Hospitality",
      },
      {
        categoryCode: "expense-general",
        code: "6804-security-service",
        name: "Security Service",
      },
      {
        categoryCode: "expense-general",
        code: "6805-license-insurance",
        name: "License, Insurance & Govt. Fees",
      },
      {
        categoryCode: "expense-depreciation",
        code: "6806-depreciation",
        name: "Depreciation",
      },
      {
        categoryCode: "expense-general",
        code: "6807-miscellaneous",
        name: "Miscellaneous Expenses",
      },
      {
        categoryCode: "expense-general",
        code: "6801-discrepancy",
        name: "Cash Over & Short",
        description:
          "Difference between the cash counted and the books at Close Day.",
      },
    ],
  ),
];

function findDuplicateValues(values: string[]) {
  const seen = new Set<string>();
  const duplicates = new Set<string>();

  for (const value of values) {
    if (seen.has(value)) {
      duplicates.add(value);
      continue;
    }

    seen.add(value);
  }

  return Array.from(duplicates);
}

export function validateDefaultFinanceSeeds() {
  const errors: string[] = [];
  const categoryCodes = DEFAULT_FINANCE_CATEGORY_SEEDS.map(
    (category) => category.code,
  );
  const accountCodes = DEFAULT_FINANCE_ACCOUNT_SEEDS.map(
    (account) => account.code,
  );
  const duplicateCategoryCodes = findDuplicateValues(categoryCodes);
  const duplicateAccountCodes = findDuplicateValues(accountCodes);
  const categoryCodeSet = new Set(categoryCodes);
  const accountCodeSet = new Set(accountCodes);

  for (const duplicate of duplicateCategoryCodes) {
    errors.push(`Duplicate finance category seed code: ${duplicate}`);
  }

  for (const duplicate of duplicateAccountCodes) {
    errors.push(`Duplicate finance account seed code: ${duplicate}`);
  }

  for (const account of DEFAULT_FINANCE_ACCOUNT_SEEDS) {
    if (!categoryCodeSet.has(account.categoryCode)) {
      errors.push(
        `Finance account seed ${account.code} references missing category ${account.categoryCode}`,
      );
    }
  }

  for (const account of DEFAULT_FINANCE_ACCOUNT_SEEDS) {
    if (account.parentCode && !accountCodeSet.has(account.parentCode)) {
      errors.push(
        `Finance account seed ${account.code} references missing parent ${account.parentCode}`,
      );
    }
  }

  for (const rule of Object.values(ACCOUNTING_POSTING_RULES)) {
    for (const line of rule.lines) {
      if (!accountCodeSet.has(line.accountCode)) {
        errors.push(
          `Posting rule ${rule.transactionType} references missing account ${line.accountCode}`,
        );
      }
    }
  }

  return errors;
}

export function assertDefaultFinanceSeeds() {
  const errors = validateDefaultFinanceSeeds();

  if (errors.length > 0) {
    throw new Error(errors.join("\n"));
  }
}
