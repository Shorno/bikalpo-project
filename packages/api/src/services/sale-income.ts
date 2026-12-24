/**
 * What a sale earns, account by account (client's Finance.pdf part 7,
 * 2026-12-24): the goods at their full price on Product Sales, the delivery
 * charge on Other Income (Delivery), and the discount given as a minus on
 * Sales Discount. Together they are always the sale's total.
 */
export const PRODUCT_SALES_CODE = "4001-product-sales";
export const DELIVERY_INCOME_CODE = "4002-delivery-charge-income";
export const OTHER_INCOME_CODE = "4014-miscellaneous-income";
export const SALES_DISCOUNT_CODE = "4015-sales-discount";

export type SaleParts = {
  delivery: number;
  discount: number;
  goods: number;
  other: number;
};

const round = (value: number) => Math.round(value * 100) / 100;
const amount = (value: number | string | null | undefined) =>
  Number(value ?? 0) || 0;

export function saleParts(sale: {
  delivery?: number;
  discount?: number;
  /** An invoice's Other Charge. */
  other?: number;
  total: number;
}): SaleParts {
  const total = round(sale.total);
  const delivery = round(sale.delivery ?? 0);
  const discount = round(sale.discount ?? 0);
  const other = round(sale.other ?? 0);
  // Tax and an exchanged cylinder's balance stay with the goods.
  const goods = round(total + discount - delivery - other);
  return goods < 0
    ? { delivery: 0, discount: 0, goods: total, other: 0 }
    : { delivery, discount, goods, other };
}

export function invoiceSaleParts(row: {
  deliveryCharge: string | number | null;
  discountAmount: string | number | null;
  grandTotal: string | number | null;
  otherCharge: string | number | null;
  shippingCharge: string | number | null;
}) {
  return saleParts({
    delivery: amount(row.deliveryCharge) + amount(row.shippingCharge),
    discount: amount(row.discountAmount),
    other: amount(row.otherCharge),
    total: amount(row.grandTotal),
  });
}

export function posSaleParts(row: {
  deliveryCharge: string | number | null;
  discount: string | number | null;
  total: string | number | null;
}) {
  return saleParts({
    delivery: amount(row.deliveryCharge),
    discount: amount(row.discount),
    total: amount(row.total),
  });
}

export function addSaleParts(rows: SaleParts[]): SaleParts {
  const sum = (key: keyof SaleParts) =>
    round(rows.reduce((total, row) => total + row[key], 0));
  return {
    delivery: sum("delivery"),
    discount: sum("discount"),
    goods: sum("goods"),
    other: sum("other"),
  };
}

/** The journal lines of a sale's income. */
export function saleIncomeLines(parts: SaleParts) {
  return [
    { accountCode: PRODUCT_SALES_CODE, credit: parts.goods, debit: 0 },
    { accountCode: DELIVERY_INCOME_CODE, credit: parts.delivery, debit: 0 },
    { accountCode: OTHER_INCOME_CODE, credit: parts.other, debit: 0 },
    { accountCode: SALES_DISCOUNT_CODE, credit: 0, debit: parts.discount },
  ].filter((line, index) => index === 0 || line.credit > 0 || line.debit > 0);
}
