/**
 * Admin Inventory Rules (the client's rules table): for each product type,
 * admin sets which rules a product of that type may use. A rule admin turns
 * OFF is shown to sellers but cannot be turned on; a rule admin turns ON is
 * the seller's choice. The same rules apply to admin's own products.
 */
import {
  DELIVERY_COST_METHODS,
  type DeliveryCostMethod,
  INVENTORY_UNITS,
  LOOSE_UNITS,
} from "./product-client-options";

/** Minimum Order: counted per unit, per order, or both. */
export const MINIMUM_ORDER_BASES = {
  unit: "Unit",
  order: "Order",
} as const;
export type MinimumOrderBasis = keyof typeof MINIMUM_ORDER_BASES;
export const MINIMUM_ORDER_BASIS_CODES = Object.keys(MINIMUM_ORDER_BASES) as [
  MinimumOrderBasis,
  ...MinimumOrderBasis[],
];

/** Delivery Charge: counted from the inventory, or once per order. */
export const DELIVERY_CHARGE_BASES = {
  inventory: "Inventory",
  order: "Order",
} as const;
export type DeliveryChargeBasis = keyof typeof DELIVERY_CHARGE_BASES;
export const DELIVERY_CHARGE_BASIS_CODES = Object.keys(
  DELIVERY_CHARGE_BASES,
) as [DeliveryChargeBasis, ...DeliveryChargeBasis[]];

/** The Delivery Cost Counting methods each basis allows. Free is in both. */
export const DELIVERY_METHODS_BY_BASIS: Record<
  DeliveryChargeBasis,
  DeliveryCostMethod[]
> = {
  inventory: [
    "free",
    "per_product",
    "per_unit",
    "per_kg",
    "per_litre",
    "per_box",
    "volume_based",
  ],
  order: ["free", "fixed_per_order", "area_based"],
};

/** Examples from the client's doc, shown beside each unit. */
export const INVENTORY_UNIT_EXAMPLES: Partial<
  Record<keyof typeof INVENTORY_UNITS, string>
> = {
  pcs: "1, 2, 5, 10, 20, 50 PCS",
  unit: "1, 2, 5, 10 Unit",
  pack: "1, 2, 5, 10 Pack",
  pkt: "1, 2, 5, 10 Packet",
  box: "1, 2, 5, 10 Box",
  ctn: "1, 2, 5 Carton",
  case: "1, 2, 5 Case",
  set: "1, 2, 5 Set",
  pr: "1, 2, 5 Pair",
  doz: "1, 2, 5 Dozen",
  bdl: "1, 2, 5 Bundle",
  bag: "1, 2, 5 Bag",
  sack: "1, 2, 5 Sack",
  btl: "1, 2, 5 Bottle",
  jar: "1, 2, 5 Jar",
  can: "1, 2, 5 Can",
  tin: "1, 2, 5 Tin",
  roll: "1, 2, 5 Roll",
  m: "1, 2, 5 Meter",
  ft: "1, 2, 5 Feet",
  kg: "1, 2, 5, 10, 25, 50 KG",
  g: "100, 250, 500, 750, 1000 G",
  l: "1, 2, 5, 10, 20 L",
  ml: "100, 250, 500, 750, 1000 ML",
  cyl: "12, 16, 33 KG",
};

export const LOOSE_UNIT_EXAMPLES: Partial<
  Record<keyof typeof LOOSE_UNITS, string>
> = {
  kg: "0.5, 1, 1.5, 2 KG",
  g: "100, 250, 500, 750 G",
  mg: "100, 250, 500, 1000 MG",
  liter: "0.5, 1, 1.5, 2 L",
  ml: "100, 250, 500, 750 ML",
  cyl: "12, 16, 33 KG",
  m: "0.5, 1, 2 Meter",
  cm: "10, 25, 50, 100 CM",
  mm: "10, 25, 50, 100 MM",
  ft: "1, 2, 5 Feet",
  in: "1, 2, 5 Inch",
  piece: "0.5, 1, 2, 5 PCS",
};

/** Variant attributes and examples from the client's doc. */
export const CLIENT_DOC_VARIANT_ATTRIBUTES: Array<{
  name: string;
  options: string[];
}> = [
  { name: "Type", options: ["New", "Exchange", "Refill"] },
  { name: "Size (Fashion)", options: ["S", "M", "L", "XL"] },
  { name: "Weight", options: ["250g", "500g", "1KG", "2KG"] },
  { name: "Pack", options: ["1 Pack", "2 Packs", "5 Packs"] },
  { name: "Size", options: ["12 KG", "16 KG", "33 KG"] },
  { name: "Colour", options: ["Black", "White", "Blue", "Red"] },
  { name: "Size (Footwear)", options: ["12", "16", "33"] },
  { name: "Brand", options: ["ACI", "PRAN", "Unilever"] },
  { name: "Storage", options: ["8/128GB", "8/256GB"] },
  { name: "Quality", options: ["Premium", "Standard", "Regular"] },
];

/** One product type's rules, as the Inventory Rules page sets them. */
export type TypeInventoryRules = {
  /** Variant List. Empty: any attribute. */
  variantAttributes: string[];
  emptyReturn: boolean;
  expiryTracking: boolean;
  /** Inventory Count units. Empty: any unit. */
  inventoryUnits: string[];
  /** Loose Inventory units. Empty: no loose inventory. */
  looseUnits: string[];
  /** Empty: no minimum order. */
  minimumOrderBasis: MinimumOrderBasis[];
  conversion: boolean;
  deliveryChargeBasis: DeliveryChargeBasis;
};

type StoredRuleSettings = {
  returnablePackAvailable?: boolean | null;
  expiryAvailable?: boolean | null;
  conversionAvailable?: boolean | null;
  variantAttributes?: string[] | null;
  inventoryUnits?: string[] | null;
  looseUnits?: string[] | null;
  minimumOrderBasis?: string[] | null;
  deliveryChargeBasis?: string | null;
};

/** The rules from a type's stored settings; null when there are none. */
export function inventoryRulesFrom(
  settings: StoredRuleSettings | null | undefined,
): TypeInventoryRules | null {
  if (!settings) return null;
  return {
    variantAttributes: settings.variantAttributes ?? [],
    emptyReturn: settings.returnablePackAvailable ?? true,
    expiryTracking: settings.expiryAvailable ?? true,
    inventoryUnits: (settings.inventoryUnits ?? []).filter(
      (unit) => unit in INVENTORY_UNITS,
    ),
    looseUnits: (settings.looseUnits ?? []).filter(
      (unit) => unit in LOOSE_UNITS,
    ),
    minimumOrderBasis: (settings.minimumOrderBasis ?? ["unit"]).filter(
      (basis): basis is MinimumOrderBasis => basis in MINIMUM_ORDER_BASES,
    ),
    conversion: settings.conversionAvailable ?? true,
    deliveryChargeBasis:
      settings.deliveryChargeBasis === "order" ? "order" : "inventory",
  };
}

const sameName = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/** Whether the type's Variant List allows this attribute. */
export function attributeAllowed(rules: TypeInventoryRules, name: string) {
  return (
    rules.variantAttributes.length === 0 ||
    rules.variantAttributes.some((allowed) => sameName(allowed, name))
  );
}

/** The Delivery Cost Counting methods the type allows. */
export function deliveryMethodsFor(rules: TypeInventoryRules | null) {
  return rules
    ? DELIVERY_METHODS_BY_BASIS[rules.deliveryChargeBasis]
    : (Object.keys(DELIVERY_COST_METHODS) as DeliveryCostMethod[]);
}

type RuleFields = {
  variantAttr1?: string | null;
  variantAttr2?: string | null;
  inventoryUnit?: string | null;
  inventoryLooseUnitEnabled?: boolean;
  inventoryLooseUnit?: string | null;
  isReturnablePack?: boolean;
  expiryEnabled?: boolean;
  conversionEnabled?: boolean;
  conversionRule?: string | null;
  minimumOrderEnabled?: boolean;
  deliveryCostMethod?: string | null;
};

/**
 * A product's rule values with everything the type does not allow turned
 * off or set to the first allowed choice.
 */
export function applyInventoryRules<T extends RuleFields>(
  details: T,
  rules: TypeInventoryRules | null,
): T {
  if (!rules) return details;
  const next = { ...details };
  for (const key of ["variantAttr1", "variantAttr2"] as const) {
    const name = next[key];
    if (name && !attributeAllowed(rules, name)) next[key] = null as T[typeof key];
  }
  if (
    rules.inventoryUnits.length > 0 &&
    next.inventoryUnit &&
    !rules.inventoryUnits.includes(next.inventoryUnit)
  ) {
    next.inventoryUnit = rules.inventoryUnits[0] as T["inventoryUnit"];
  }
  if (rules.looseUnits.length === 0) {
    next.inventoryLooseUnitEnabled = false as T["inventoryLooseUnitEnabled"];
  } else if (
    next.inventoryLooseUnit &&
    !rules.looseUnits.includes(next.inventoryLooseUnit)
  ) {
    next.inventoryLooseUnit = rules.looseUnits[0] as T["inventoryLooseUnit"];
  }
  if (!rules.emptyReturn) {
    next.isReturnablePack = false as T["isReturnablePack"];
  }
  if (!rules.expiryTracking) next.expiryEnabled = false as T["expiryEnabled"];
  if (!rules.conversion) {
    next.conversionEnabled = false as T["conversionEnabled"];
    if (next.conversionRule) next.conversionRule = "" as T["conversionRule"];
  }
  if (rules.minimumOrderBasis.length === 0) {
    next.minimumOrderEnabled = false as T["minimumOrderEnabled"];
  }
  if (
    next.deliveryCostMethod &&
    !deliveryMethodsFor(rules).includes(
      next.deliveryCostMethod as DeliveryCostMethod,
    )
  ) {
    next.deliveryCostMethod = "free" as T["deliveryCostMethod"];
  }
  return next;
}
