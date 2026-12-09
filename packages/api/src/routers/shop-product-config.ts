import { brandProductName } from "./helpers/brand-product-name";
import { withOwnerRetailPrices } from "./helpers/seller-variant-prices";
import {
  withCoreTypeRuleSettings,
  withInventoryRules,
  withInventoryRulesForProduct,
} from "./helpers/product-type-rules";
import { db } from "@bikalpo-project/db";
import {
  RETAILER_BRAND_CREATION_MODE,
  validateBrandCreationSubmission,
} from "@bikalpo-project/db/brand-creation";
import {
  adminProductGenerationTemplate,
  brand,
  coreProductIdentity,
  inventory,
  product,
  productBrand,
  productImage,
  productVariant,
  productVariantPrice,
  shopProductGenerationTemplate,
  variantOption,
} from "@bikalpo-project/db/schema";
import { ORPCError } from "@orpc/server";
import { and, count, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { shopPermissionProcedure } from "../index";
import { recalculateOffersForShopProduct } from "../services/open-order-matching";
import { shopTenantId } from "../shop-portal-scope";
import {
  type CatalogOwner,
  coreVisibleToOwner,
  isVisibleToOwner,
  visibleToOwner,
} from "./helpers/catalog-owner";
import { catalogProductCode } from "./helpers/generate-sku";
import {
  createStoreBrand,
  createStoreBrandInput,
  createStoreCoreProduct,
  createStoreCoreProductInput,
  createStoreSubCategory,
  createStoreSubCategoryInput,
  createStoreVariant,
  createStoreVariantInput,
  requestStoreProductApproval,
  storeDraftConfiguration,
  storeDraftConfigurationInput,
  storeIdentityOptions,
} from "./helpers/store-catalog";
import {
  isConcreteVariantOption,
  linkProductVariantsToCatalog,
  resolveConcreteVariantForConfig,
} from "./helpers/sync-generated-variants";
import {
  deliveryColumns,
  deliveryDetailsShape,
  publishShape,
  publishStatusFor,
  sellerRetailPrice,
  sellerVariantPriceShape,
} from "./helpers/product-delivery";

const configuredVariantSchema = z.object({
  variantOptionId: z.number().int().positive(),
  exchangeEnabled: z.boolean().default(false),
  exchangeCreditAmount: z.coerce
    .number()
    .finite()
    .min(0)
    .max(99_999_999)
    .default(0)
    .transform((value) => value.toFixed(2)),
  ...sellerVariantPriceShape,
  /** LPG Variant Table: allowed Type options → price ("" = no price). */
  saleTypePrices: z
    .record(
      z.string().trim().min(1).max(50),
      z.string().regex(/^(\d+(\.\d{1,2})?)?$/),
    )
    .optional()
    .nullable(),
});

const templateDetailsSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().optional().nullable(),
  shortDescription: z.string().max(500).optional().nullable(),
  videoUrl: z.string().max(500).optional().nullable(),
  image: z.string().min(1),
  additionalImages: z.array(z.string()).default([]),
  features: z
    .array(
      z.object({
        title: z.string(),
        items: z.array(z.object({ key: z.string(), value: z.string() })),
      }),
    )
    .default([]),
  trackingType: z.enum(["none", "batch", "serial"]).default("none"),
  returnPolicyEnabled: z.boolean().default(true),
  expiryEnabled: z.boolean().default(false),
  damageControlEnabled: z.boolean().default(false),
  stockTrackingEnabled: z.boolean().default(true),
  minimumOrderEnabled: z.boolean().default(true),
  minimumOrderQty: z.string().default("1"),
  conversionEnabled: z.boolean().default(false),
  inventoryLooseUnitEnabled: z.boolean().default(false),
  inventoryLooseUnit: z.string().default("kg"),
  isReturnablePack: z.boolean().default(false),
  defaultPackDepositAmount: z.string().default("0"),
  allowedPackBrands: z.array(z.string()).default([]),
  allowedPackSizes: z.array(z.string()).default([]),
  ...deliveryDetailsShape,
  visibility: z.enum(["public", "private", "unlisted"]).default("private"),
});

const configureSchema = z.object({
  ...publishShape,
  coreProductId: z.number().int().positive(),
  expectedVersion: z.number().int().positive().optional().nullable(),
  details: templateDetailsSchema,
  brands: z
    .array(
      z.object({
        brandId: z.number().int().positive(),
        variants: z.array(configuredVariantSchema).min(1),
      }),
    )
    .min(1),
});

const updateSchema = z.object({
  productId: z.number().int().positive(),
  details: templateDetailsSchema.extend({
    status: z.enum(["active", "draft", "inactive"]),
  }),
  variants: z.array(configuredVariantSchema).min(1),
});

type TemplateDetails = z.infer<typeof templateDetailsSchema>;

function fullTemplateDetails(
  core: { name: string; slug: string },
  details: TemplateDetails,
) {
  return {
    name: details.name,
    slug: core.slug,
    description: details.description ?? null,
    shortDescription: details.shortDescription ?? null,
    videoUrl: details.videoUrl ?? null,
    size: "—",
    price: "0",
    image: details.image,
    additionalImages: details.additionalImages,
    features: details.features,
    inStock: false,
    isFeatured: false,
    reorderLevel: 0,
    supplier: null,
    isReturnablePack: details.isReturnablePack,
    defaultPackDepositAmount: details.defaultPackDepositAmount,
    allowedPackBrands: details.allowedPackBrands,
    allowedPackSizes: details.allowedPackSizes,
    returnPolicyEnabled: details.returnPolicyEnabled,
    trackingType: details.trackingType,
    expiryEnabled: details.expiryEnabled,
    damageControlEnabled: details.damageControlEnabled,
    stockTrackingEnabled: details.stockTrackingEnabled,
    minimumOrderEnabled: details.minimumOrderEnabled,
    minimumOrderQty: details.minimumOrderQty,
    conversionEnabled: details.conversionEnabled,
    inventoryLooseUnitEnabled: details.inventoryLooseUnitEnabled,
    inventoryLooseUnit: details.inventoryLooseUnit,
    ...deliveryColumns(details),
    visibility: details.visibility,
    scheduledAt: null,
    status: "draft" as const,
  };
}

function shopOwner(shopId: string): CatalogOwner {
  return { ownerType: "shop", ownerId: shopId };
}

function optionIsValid(
  option: {
    isActive: boolean;
    typeId: number | null;
    categoryId: number | null;
    ownerType?: string | null;
    ownerId?: string | null;
  },
  typeId: number | null,
  categoryId: number,
  owner: CatalogOwner,
) {
  return (
    option.isActive &&
    // Global variants, or this shop's own store-only variants.
    isVisibleToOwner(option, owner) &&
    ((option.typeId === null && option.categoryId === null) ||
      (option.typeId === typeId && option.categoryId === null) ||
      (option.typeId === typeId && option.categoryId === categoryId))
  );
}

async function assertNoShopStock(
  tx: any,
  shopId: string,
  variantIds: number[],
  label: string,
) {
  if (variantIds.length === 0) return;
  const [live] = await tx
    .select({ count: count() })
    .from(inventory)
    .where(
      and(
        eq(inventory.ownerType, "shop"),
        eq(inventory.ownerId, shopId),
        inArray(inventory.variantId, variantIds),
        sql`(${inventory.availableQty}::numeric > 0 OR ${inventory.reservedQty}::numeric > 0)`,
      ),
    );
  if (Number(live?.count ?? 0) > 0) {
    throw new ORPCError("CONFLICT", {
      message: `${label} still has available or reserved stock. Resolve stock before removing it.`,
    });
  }
}

async function loadScopedOptions(
  tx: any,
  optionIds: number[],
  typeId: number | null,
  categoryId: number,
  owner: CatalogOwner,
): Promise<Map<number, any>> {
  const rows = optionIds.length
    ? await tx.query.variantOption.findMany({
        where: inArray(variantOption.id, optionIds),
      })
    : [];
  if (rows.length !== optionIds.length) {
    throw new ORPCError("BAD_REQUEST", {
      message: "One or more selected variants are invalid",
    });
  }
  for (const option of rows) {
    if (!optionIsValid(option, typeId, categoryId, owner)) {
      throw new ORPCError("BAD_REQUEST", {
        message: `Variant "${option.name}" is not available for this core product`,
      });
    }
    resolveConcreteVariantForConfig(option);
  }
  return new Map<number, any>(
    rows.map((row: any): [number, any] => [row.id, row]),
  );
}

async function syncProductVariants({
  tx,
  shopId,
  targetProduct,
  brandId,
  desiredVariants,
  optionMap,
  details,
}: {
  tx: any;
  shopId: string;
  targetProduct: any;
  brandId: number;
  desiredVariants: Array<z.infer<typeof configuredVariantSchema>>;
  optionMap: Map<number, any>;
  details: TemplateDetails;
}) {
  const desiredOptionIds = desiredVariants.map((row) => row.variantOptionId);
  const configurationByOption = new Map(
    desiredVariants.map((row) => [row.variantOptionId, row]),
  );
  const existingVariants = targetProduct.variants ?? [];
  const existingByOption = new Map(
    existingVariants
      .filter((row: any) => row.sourceVariantOptionId !== null)
      .map((row: any) => [row.sourceVariantOptionId, row]),
  );
  const desiredSet = new Set(desiredOptionIds);
  const removed = existingVariants.filter(
    (row: any) =>
      row.sourceVariantOptionId !== null &&
      !desiredSet.has(row.sourceVariantOptionId),
  );
  await assertNoShopStock(
    tx,
    shopId,
    removed.map((row: any) => row.id),
    targetProduct.name,
  );
  if (removed.length > 0) {
    const removedIds = removed.map((row: any) => row.id);
    await tx
      .update(productVariant)
      .set({ isActive: false })
      .where(inArray(productVariant.id, removedIds));
    await tx
      .update(productVariantPrice)
      .set({ isActive: false, updatedAt: new Date() })
      .where(
        and(
          eq(productVariantPrice.productId, targetProduct.id),
          inArray(
            productVariantPrice.variantOptionId,
            removed.map((row: any) => row.sourceVariantOptionId),
          ),
        ),
      );
  }

  for (const [sortOrder, optionId] of desiredOptionIds.entries()) {
    const option = optionMap.get(optionId)!;
    const resolved = resolveConcreteVariantForConfig(option);
    const cylinderSale = configurationByOption.get(optionId)!;
    const label = resolved.label;
    const existing = existingByOption.get(optionId) as any;
    if (existing) {
      await tx
        .update(productVariant)
        .set({
          isActive: true,
          unitLabel: label,
          quantitySelectorLabel: label,
          packagingType: resolved.packagingType,
          weightKg: resolved.weightKg,
          orderUnit: resolved.orderUnit,
          packType: resolved.packType,
          packWeightKg: resolved.weightKg || null,
          sellUnit: label,
          sortOrder,
          exchangeEnabled: cylinderSale.exchangeEnabled,
          exchangeCreditAmount: cylinderSale.exchangeEnabled
            ? cylinderSale.exchangeCreditAmount
            : "0.00",
        })
        .where(eq(productVariant.id, existing.id));
      const existingPrice = await tx.query.productVariantPrice.findFirst({
        where: and(
          eq(productVariantPrice.productId, targetProduct.id),
          eq(productVariantPrice.variantOptionId, optionId),
          eq(productVariantPrice.brandId, brandId),
        ),
      });
      if (existingPrice) {
        await tx
          .update(productVariantPrice)
          .set({
            isActive: true,
            sortOrder,
            updatedAt: new Date(),
            ...saleTypePricesUpdate(cylinderSale.saleTypePrices),
          })
          .where(eq(productVariantPrice.id, existingPrice.id));
      } else {
        await tx.insert(productVariantPrice).values({
          productId: targetProduct.id,
          variantOptionId: optionId,
          brandId,
          consumerPrice: "0",
          sortOrder,
          saleTypePrices: cylinderSale.saleTypePrices ?? null,
        });
      }
      await tx
        .insert(inventory)
        .values({
          ownerType: "shop",
          ownerId: shopId,
          variantId: existing.id,
          availableQty: "0",
          retailPrice: null,
        })
        .onConflictDoNothing({
          target: [inventory.ownerType, inventory.ownerId, inventory.variantId],
        });
      // An empty price in Create Product keeps the current selling price.
      const enteredPrice = sellerRetailPrice(cylinderSale.retailPrice);
      if (enteredPrice) {
        await tx
          .update(inventory)
          .set({
            retailPrice: enteredPrice,
            priceUpdatedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(inventory.ownerType, "shop"),
              eq(inventory.ownerId, shopId),
              eq(inventory.variantId, existing.id),
            ),
          );
      }
      continue;
    }

    const [priceRow] = await tx
      .insert(productVariantPrice)
      .values({
        productId: targetProduct.id,
        variantOptionId: optionId,
        brandId,
        consumerPrice: "0",
        sortOrder,
        saleTypePrices: cylinderSale.saleTypePrices ?? null,
      })
      .returning();
    const [variantRow] = await tx
      .insert(productVariant)
      .values({
        productId: targetProduct.id,
        brandId,
        size: option.size ?? null,
        sku: `SHOP-${targetProduct.id}-B${brandId}-VO${option.id}-${sortOrder}`,
        unitLabel: label,
        quantitySelectorLabel: label,
        packagingType: resolved.packagingType,
        weightKg: resolved.weightKg,
        price: "0",
        orderMin: details.minimumOrderEnabled ? details.minimumOrderQty : "1",
        orderUnit: resolved.orderUnit,
        packType: resolved.packType,
        packWeightKg: resolved.weightKg || null,
        sellUnit: label,
        variantType: "retail",
        orderType: "b2c",
        visibilityRole: "consumer",
        stockSource: "shop",
        sourceVariantPriceId: priceRow!.id,
        sourceVariantOptionId: option.id,
        stockQuantity: 0,
        reorderLevel: 0,
        sortOrder,
        isActive: true,
        exchangeEnabled: cylinderSale.exchangeEnabled,
        exchangeCreditAmount: cylinderSale.exchangeEnabled
          ? cylinderSale.exchangeCreditAmount
          : "0.00",
      })
      .returning();
    await tx.insert(inventory).values({
      ownerType: "shop",
      ownerId: shopId,
      variantId: variantRow!.id,
      availableQty: "0",
      retailPrice: sellerRetailPrice(cylinderSale.retailPrice),
    });
  }

  await linkProductVariantsToCatalog(tx, targetProduct.id);
}

/** Saves were sent without the Variant Table keep their Type prices. */
function saleTypePricesUpdate(
  saleTypePrices: Record<string, string> | null | undefined,
) {
  return saleTypePrices === undefined ? {} : { saleTypePrices };
}

export const shopProductConfigEndpoints = {
  /** "Create brand" in Create Product: a store-only brand for this shop. */
  createShopStoreBrand: shopPermissionProcedure(
    "shop_product_catalog",
    "update",
  )
    .input(createStoreBrandInput)
    .handler(async ({ context, input }) =>
      createStoreBrand(shopOwner(shopTenantId(context.session.user)), input),
    ),

  /** "+ variant" in Create Product: a store-only variant, no admin request. */
  createShopStoreVariant: shopPermissionProcedure(
    "shop_product_catalog",
    "update",
  )
    .input(createStoreVariantInput)
    .handler(async ({ context, input }) =>
      createStoreVariant(shopOwner(shopTenantId(context.session.user)), input),
    ),

  /** Type, Category, Sub category and Core identity for Create Product. */
  getShopIdentityOptions: shopPermissionProcedure(
    "shop_product_catalog",
    "view",
  ).handler(async ({ context }) =>
    storeIdentityOptions(shopOwner(shopTenantId(context.session.user))),
  ),

  /** "Add" in the Create Product Sub category search. */
  createShopSubCategory: shopPermissionProcedure(
    "shop_product_catalog",
    "update",
  )
    .input(createStoreSubCategoryInput)
    .handler(async ({ input }) => createStoreSubCategory(input)),

  /** "Add" in the Create Product Core identity search: store-only. */
  createShopCoreProduct: shopPermissionProcedure(
    "shop_product_catalog",
    "update",
  )
    .input(createStoreCoreProductInput)
    .handler(async ({ context, input }) =>
      createStoreCoreProduct(
        shopOwner(shopTenantId(context.session.user)),
        input,
      ),
    ),

  /** Create Product's form setup while the Product Name is not saved. */
  getShopDraftConfiguration: shopPermissionProcedure(
    "shop_product_catalog",
    "view",
  )
    .input(storeDraftConfigurationInput)
    .handler(async ({ context, input }) =>
      storeDraftConfiguration(
        shopOwner(shopTenantId(context.session.user)),
        input,
        RETAILER_BRAND_CREATION_MODE,
      ),
    ),

  getShopCoreConfiguration: shopPermissionProcedure(
    "shop_product_catalog",
    "view",
  )
    .input(z.object({ coreProductId: z.number().int().positive() }))
    .handler(async ({ context, input }) => {
      const shopId = shopTenantId(context.session.user);
      const core = await db.query.coreProductIdentity.findFirst({
        where: and(
          eq(coreProductIdentity.id, input.coreProductId),
          coreVisibleToOwner(shopOwner(shopId)),
        ),
        with: {
          category: { with: { type: { with: { ruleSettings: true } } } },
          subCategory: true,
        },
      });
      if (!core) {
        throw new ORPCError("NOT_FOUND", {
          message: "Product not found",
        });
      }

      const [adminTemplate, shopTemplate, adminProducts, currentProducts] =
        await Promise.all([
          db.query.adminProductGenerationTemplate.findFirst({
            where: eq(adminProductGenerationTemplate.coreProductId, core.id),
          }),
          db.query.shopProductGenerationTemplate.findFirst({
            where: and(
              eq(shopProductGenerationTemplate.coreProductId, core.id),
              eq(shopProductGenerationTemplate.shopId, shopId),
            ),
          }),
          db.query.product.findMany({
            where: and(
              eq(product.coreProductId, core.id),
              eq(product.creatorSource, "admin"),
              eq(product.status, "active"),
            ),
            with: {
              brand: true,
              variantPrices: {
                where: eq(productVariantPrice.isActive, true),
                with: { variantOption: true },
              },
            },
          }),
          db.query.product.findMany({
            where: and(
              eq(product.coreProductId, core.id),
              eq(product.creatorSource, "shop"),
              eq(product.createdById, shopId),
            ),
            with: {
              brand: true,
              variants: { with: { sourceVariantOption: true } },
            },
          }),
        ]);

      const owner = shopOwner(shopId);
      const [brands, allVariantOptions] = await Promise.all([
        db.query.brand.findMany({
          where: visibleToOwner(brand, owner),
          orderBy: [brand.name],
        }),
        db.query.variantOption.findMany({
          where: and(
            eq(variantOption.isActive, true),
            visibleToOwner(variantOption, owner),
          ),
          orderBy: [variantOption.sortOrder, variantOption.name],
        }),
      ]);
      const typeId = core.category?.typeId ?? null;
      const variantOptions = allVariantOptions.filter(
        (option) =>
          optionIsValid(option, typeId, core.categoryId, owner) &&
          isConcreteVariantOption(option),
      );
      // This shop's selling prices, so Create Product can show them.
      const currentVariantIds = currentProducts.flatMap((row) =>
        row.variants.map((variant) => variant.id),
      );
      const priceRows = currentVariantIds.length
        ? await db
            .select({
              variantId: inventory.variantId,
              retailPrice: inventory.retailPrice,
            })
            .from(inventory)
            .where(
              and(
                eq(inventory.ownerType, "shop"),
                eq(inventory.ownerId, shopId),
                inArray(inventory.variantId, currentVariantIds),
              ),
            )
        : [];
      const retailPriceByVariant = new Map(
        priceRows.map((row) => [row.variantId, row.retailPrice]),
      );
      // The Variant Table's Type options and prices for each size.
      const currentProductIds = currentProducts.map((row) => row.id);
      const saleTypeRows = currentProductIds.length
        ? await db
            .select({
              productId: productVariantPrice.productId,
              variantOptionId: productVariantPrice.variantOptionId,
              saleTypePrices: productVariantPrice.saleTypePrices,
            })
            .from(productVariantPrice)
            .where(inArray(productVariantPrice.productId, currentProductIds))
        : [];
      const saleTypePricesOf = new Map(
        saleTypeRows.map((row) => [
          `${row.productId}:${row.variantOptionId}`,
          row.saleTypePrices,
        ]),
      );

      return {
        core: {
          ...withCoreTypeRuleSettings(core),
          brandCreationMode: RETAILER_BRAND_CREATION_MODE,
        },
        version: shopTemplate?.version ?? null,
        sourceAdminTemplateVersion:
          shopTemplate?.sourceAdminTemplateVersion ??
          adminTemplate?.version ??
          null,
        defaults: shopTemplate?.details ??
          adminTemplate?.details ?? {
            name: core.name,
            slug: core.slug,
            image: core.image,
            additionalImages: [],
            features: [],
          },
        adminDefaults: adminTemplate?.details ?? null,
        adminPreset: {
          available: adminProducts.length > 0,
          templateVersion: adminTemplate?.version ?? null,
          brands: adminProducts
            .filter((row) => row.brandId !== null)
            .map((row) => ({
              brandId: row.brandId!,
              brandName: row.brand?.name ?? "Unknown brand",
              sourceProductId: row.id,
              variants: row.variantPrices.map((price) => ({
                variantOptionId: price.variantOptionId,
                variantOptionName: price.variantOption?.name ?? null,
                definitionKind: price.variantOption?.definitionKind ?? null,
                definition: price.variantOption?.definition ?? null,
                needsReview: price.variantOption?.needsReview ?? true,
              })),
            })),
        },
        current: currentProducts.map((row) => ({
          productId: row.id,
          productName: row.name,
          productSlug: row.slug,
          productImage: row.image,
          brandId: row.brandId,
          brandName: row.brand?.name ?? null,
          status: row.status,
          variants: row.variants
            .filter((variant) => variant.sourceVariantOptionId !== null)
            .map((variant) => ({
              variantId: variant.id,
              variantOptionId: variant.sourceVariantOptionId!,
              variantOptionName: variant.sourceVariantOption?.name ?? null,
              isActive: variant.isActive,
              definitionKind:
                variant.sourceVariantOption?.definitionKind ?? null,
              definition: variant.sourceVariantOption?.definition ?? null,
              needsReview: variant.sourceVariantOption?.needsReview ?? true,
              exchangeEnabled: variant.exchangeEnabled,
              exchangeCreditAmount: variant.exchangeCreditAmount,
              retailPrice: retailPriceByVariant.get(variant.id) ?? null,
              saleTypePrices:
                saleTypePricesOf.get(
                  `${row.id}:${variant.sourceVariantOptionId}`,
                ) ?? null,
            })),
        })),
        options: { brands, variantOptions },
      };
    }),

  configureShopCoreProducts: shopPermissionProcedure(
    "shop_product_catalog",
    "update",
  )
    .input(configureSchema)
    .handler(async ({ context, input }) => {
      const shopId = shopTenantId(context.session.user);
      input.details = await withInventoryRules(
        input.coreProductId,
        input.details,
      );
      const brandIds = input.brands.map((row) => row.brandId);
      if (new Set(brandIds).size !== brandIds.length) {
        throw new ORPCError("BAD_REQUEST", {
          message: "A brand can only be selected once",
        });
      }
      for (const row of input.brands) {
        const ids = row.variants.map((variant) => variant.variantOptionId);
        if (new Set(ids).size !== ids.length) {
          throw new ORPCError("BAD_REQUEST", {
            message: "A variant can only be selected once per brand",
          });
        }
      }

      const result = await db.transaction(async (tx) => {
        const core = await tx.query.coreProductIdentity.findFirst({
          where: and(
            eq(coreProductIdentity.id, input.coreProductId),
            coreVisibleToOwner(shopOwner(shopId)),
          ),
          with: { category: { with: { type: true } }, subCategory: true },
        });
        if (!core) {
          throw new ORPCError("NOT_FOUND", {
            message: "Product not found",
          });
        }
        const submission = validateBrandCreationSubmission(
          RETAILER_BRAND_CREATION_MODE,
          input.brands.length,
        );
        if (!submission.valid) {
          throw new ORPCError("BAD_REQUEST", { message: submission.message });
        }
        const requestedExchangeVariants = input.brands.flatMap((row) =>
          row.variants.filter((variant) => variant.exchangeEnabled),
        );
        if (
          core.category?.type?.family !== "lpg" &&
          requestedExchangeVariants.length > 0
        ) {
          throw new ORPCError("BAD_REQUEST", {
            message:
              "Empty cylinder exchange is only available for LPG products",
          });
        }
        const existingTemplate =
          await tx.query.shopProductGenerationTemplate.findFirst({
            where: and(
              eq(shopProductGenerationTemplate.coreProductId, core.id),
              eq(shopProductGenerationTemplate.shopId, shopId),
            ),
          });
        if (
          input.expectedVersion != null &&
          existingTemplate?.version !== input.expectedVersion
        ) {
          throw new ORPCError("CONFLICT", {
            message:
              "This configuration changed in another session. Reload it.",
          });
        }

        const brandRows = await tx.query.brand.findMany({
          where: and(
            inArray(brand.id, brandIds),
            eq(brand.isActive, true),
            visibleToOwner(brand, shopOwner(shopId)),
          ),
        });
        if (brandRows.length !== brandIds.length) {
          throw new ORPCError("BAD_REQUEST", {
            message: "One or more selected brands are not approved",
          });
        }
        const brandMap = new Map(brandRows.map((row) => [row.id, row]));
        const optionIds = [
          ...new Set(
            input.brands.flatMap((row) =>
              row.variants.map((variant) => variant.variantOptionId),
            ),
          ),
        ];
        const optionMap = await loadScopedOptions(
          tx,
          optionIds,
          core.category?.typeId ?? null,
          core.categoryId,
          shopOwner(shopId),
        );
        const adminProducts = await tx.query.product.findMany({
          where: and(
            eq(product.coreProductId, core.id),
            eq(product.creatorSource, "admin"),
          ),
        });
        const existingProducts = await tx.query.product.findMany({
          where: and(
            eq(product.coreProductId, core.id),
            eq(product.creatorSource, "shop"),
            eq(product.createdById, shopId),
          ),
          with: { variants: true },
        });
        const adminTemplate =
          await tx.query.adminProductGenerationTemplate.findFirst({
            where: eq(adminProductGenerationTemplate.coreProductId, core.id),
          });
        const adminByBrand = new Map(
          adminProducts
            .filter((row) => row.brandId !== null)
            .map((row) => [row.brandId!, row]),
        );
        const existingByBrand = new Map(
          existingProducts
            .filter((row) => row.brandId !== null)
            .map((row) => [row.brandId!, row]),
        );
        const template = fullTemplateDetails(core, input.details);
        const created: number[] = [];
        const updated: number[] = [];
        const deactivated: number[] = [];

        for (const brandConfig of input.brands) {
          const brandRow = brandMap.get(brandConfig.brandId)!;
          let targetProduct = existingByBrand.get(brandRow.id) as any;
          if (!targetProduct) {
            const baseSlug =
              `${brandRow.slug}-${core.slug}-${shopId.slice(0, 6)}`
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, "-")
                .replace(/(^-|-$)/g, "")
                .slice(0, 140);
            let slug = baseSlug;
            let suffix = 2;
            while (
              await tx.query.product.findFirst({
                where: eq(product.slug, slug),
                columns: { id: true },
              })
            ) {
              slug = `${baseSlug}-${suffix++}`;
            }
            const [inserted] = await tx
              .insert(product)
              .values({
                name: brandProductName(brandRow.name, input.details.name),
                slug,
                description: input.details.description ?? null,
                shortDescription: input.details.shortDescription ?? null,
                videoUrl: input.details.videoUrl ?? null,
                categoryId: core.categoryId,
                subCategoryId: core.subCategoryId,
                brandId: brandRow.id,
                coreProductId: core.id,
                size: "—",
                price: "0",
                sku: `SHOP-${shopId.slice(0, 6)}-${core.id}-${brandRow.id}`,
                catalogCode: catalogProductCode(
                  core.catalogCode,
                  brandRow.skuCode,
                ),
                image: input.details.image,
                features: input.details.features,
                trackingType: input.details.trackingType,
                returnPolicyEnabled: input.details.returnPolicyEnabled,
                expiryEnabled: input.details.expiryEnabled,
                damageControlEnabled: input.details.damageControlEnabled,
                stockTrackingEnabled: input.details.stockTrackingEnabled,
                minimumOrderEnabled: input.details.minimumOrderEnabled,
                minimumOrderQty: input.details.minimumOrderQty,
                conversionEnabled: input.details.conversionEnabled,
                inventoryLooseUnitEnabled:
                  input.details.inventoryLooseUnitEnabled,
                inventoryLooseUnit: input.details.inventoryLooseUnit,
                ...deliveryColumns(input.details),
                isReturnablePack: input.details.isReturnablePack,
                defaultPackDepositAmount:
                  input.details.defaultPackDepositAmount,
                allowedPackBrands: input.details.allowedPackBrands,
                allowedPackSizes: input.details.allowedPackSizes,
                visibility: input.details.visibility,
                status: publishStatusFor(input.publish, brandRow.id, "active"),
                inStock: false,
                creatorSource: "shop",
                createdById: shopId,
                derivedFromProductId: adminByBrand.get(brandRow.id)?.id ?? null,
              })
              .returning();
            if (!inserted) {
              throw new ORPCError("INTERNAL_SERVER_ERROR", {
                message: `Could not create ${brandRow.name} product`,
              });
            }
            targetProduct = { ...inserted, variants: [] };
            await tx.insert(productBrand).values({
              productId: inserted.id,
              brandId: brandRow.id,
            });
            if (input.details.additionalImages.length > 0) {
              await tx.insert(productImage).values(
                input.details.additionalImages.map((imageUrl) => ({
                  productId: inserted.id,
                  imageUrl,
                })),
              );
            }
            created.push(inserted.id);
          } else {
            const nextStatus = publishStatusFor(
              input.publish,
              brandRow.id,
              "active",
            );
            if (targetProduct.status !== nextStatus) {
              await tx
                .update(product)
                .set({ status: nextStatus })
                .where(eq(product.id, targetProduct.id));
            }
            updated.push(targetProduct.id);
          }

          await syncProductVariants({
            tx,
            shopId,
            targetProduct,
            brandId: brandRow.id,
            desiredVariants: brandConfig.variants,
            optionMap,
            details: input.details,
          });
        }

        await tx
          .insert(shopProductGenerationTemplate)
          .values({
            coreProductId: core.id,
            shopId,
            version: 1,
            sourceAdminTemplateVersion:
              existingTemplate?.sourceAdminTemplateVersion ??
              adminTemplate?.version ??
              null,
            details: template,
            createdById: shopId,
          })
          .onConflictDoUpdate({
            target: [
              shopProductGenerationTemplate.shopId,
              shopProductGenerationTemplate.coreProductId,
            ],
            set: {
              version: sql`${shopProductGenerationTemplate.version} + 1`,
              sourceAdminTemplateVersion:
                existingTemplate?.sourceAdminTemplateVersion ??
                adminTemplate?.version ??
                null,
              details: template,
              createdById: shopId,
              updatedAt: new Date(),
            },
          });

        // Exchange is saved per variant above: on only when an Exchange
        // price was entered. Empty Pack Return does not change it.
        return { created, updated, deactivated };
      });
      const recalculatedOrderIds = new Set<number>();
      for (const productId of [...result.updated, ...result.deactivated]) {
        for (const orderId of await recalculateOffersForShopProduct(
          productId,
          shopId,
        )) {
          recalculatedOrderIds.add(orderId);
        }
      }
      for (const orderId of recalculatedOrderIds) {
        context.realtime.emitToOrder(orderId, "open-order:offer-updated", {
          orderId,
          reason: "retailer_exchange_configuration_changed",
        });
      }
      // A product this store created goes to admin for approval.
      const approvalRequest = await requestStoreProductApproval(
        shopOwner(shopId),
        input.coreProductId,
        context.session.user.id,
      );
      return {
        ...result,
        recalculatedOpenOrders: recalculatedOrderIds.size,
        approvalRequested: !!approvalRequest,
      };
    }),

  getShopOwnedProductForEdit: shopPermissionProcedure("shop_products", "view")
    .input(z.object({ productId: z.number().int().positive() }))
    .handler(async ({ context, input }) => {
      const shopId = shopTenantId(context.session.user);
      const found = await db.query.product.findFirst({
        where: and(
          eq(product.id, input.productId),
          eq(product.creatorSource, "shop"),
          eq(product.createdById, shopId),
        ),
        with: {
          brand: { columns: { id: true, name: true, slug: true } },
          category: {
            columns: { id: true, name: true, typeId: true },
            with: { type: { with: { ruleSettings: true } } },
          },
          subCategory: { columns: { id: true, name: true } },
          coreProduct: { columns: { id: true, name: true, image: true } },
          images: true,
          productBrands: { with: { brand: true } },
          variantPrices: { with: { variantOption: true } },
          variants: {
            with: { sourceVariantOption: true },
          },
        },
      });
      if (!found || !found.coreProductId || !found.brandId) {
        throw new ORPCError("NOT_FOUND", {
          message: "Retailer product not found or is not configurable",
        });
      }
      const owner = shopOwner(shopId);
      const allOptions = await db.query.variantOption.findMany({
        where: and(
          eq(variantOption.isActive, true),
          visibleToOwner(variantOption, owner),
        ),
        orderBy: [variantOption.sortOrder, variantOption.name],
      });
      const options = allOptions.filter(
        (option) =>
          optionIsValid(
            option,
            found.category?.typeId ?? null,
            found.categoryId,
            owner,
          ) && isConcreteVariantOption(option),
      );
      return {
        product: await withOwnerRetailPrices(found, "shop", shopId),
        options: { variantOptions: options },
      };
    }),

  updateShopOwnedProduct: shopPermissionProcedure("shop_products", "update")
    .input(updateSchema)
    .handler(async ({ context, input }) => {
      const shopId = shopTenantId(context.session.user);
      input.details = await withInventoryRulesForProduct(
        input.productId,
        input.details,
      );
      const optionIds = input.variants.map((row) => row.variantOptionId);
      if (new Set(optionIds).size !== optionIds.length) {
        throw new ORPCError("BAD_REQUEST", {
          message: "A variant can only be selected once",
        });
      }
      const result = await db.transaction(async (tx) => {
        const existing = await tx.query.product.findFirst({
          where: and(
            eq(product.id, input.productId),
            eq(product.creatorSource, "shop"),
            eq(product.createdById, shopId),
          ),
          with: {
            brand: true,
            category: {
              columns: { typeId: true },
              with: {
                type: { columns: { family: true, name: true, slug: true } },
              },
            },
            coreProduct: true,
            variants: true,
          },
        });
        if (!existing || !existing.coreProductId || !existing.brandId) {
          throw new ORPCError("NOT_FOUND", {
            message: "Retailer product not found or is not configurable",
          });
        }
        if (
          existing.category?.type?.family !== "lpg" &&
          input.variants.some((row) => row.exchangeEnabled)
        ) {
          throw new ORPCError("BAD_REQUEST", {
            message:
              "Empty cylinder exchange is only available for LPG products",
          });
        }
        const optionMap = await loadScopedOptions(
          tx,
          optionIds,
          existing.category?.typeId ?? null,
          existing.categoryId,
          shopOwner(shopId),
        );
        await syncProductVariants({
          tx,
          shopId,
          targetProduct: existing,
          brandId: existing.brandId,
          desiredVariants: input.variants,
          optionMap,
          details: input.details,
        });
        const anyExchangeEnabled = input.variants.some(
          (row) => row.exchangeEnabled,
        );
        await tx
          .update(product)
          .set({
            name: input.details.name,
            description: input.details.description ?? null,
            shortDescription: input.details.shortDescription ?? null,
            videoUrl: input.details.videoUrl ?? null,
            image: input.details.image,
            features: input.details.features,
            trackingType: input.details.trackingType,
            returnPolicyEnabled: input.details.returnPolicyEnabled,
            expiryEnabled: input.details.expiryEnabled,
            damageControlEnabled: input.details.damageControlEnabled,
            stockTrackingEnabled: input.details.stockTrackingEnabled,
            minimumOrderEnabled: input.details.minimumOrderEnabled,
            minimumOrderQty: input.details.minimumOrderQty,
            conversionEnabled: input.details.conversionEnabled,
            inventoryLooseUnitEnabled: input.details.inventoryLooseUnitEnabled,
            inventoryLooseUnit: input.details.inventoryLooseUnit,
            ...deliveryColumns(input.details),
            // Empty Pack Return as ticked; Exchange always needs it.
            isReturnablePack:
              input.details.isReturnablePack || anyExchangeEnabled,
            defaultPackDepositAmount: input.details.defaultPackDepositAmount,
            allowedPackBrands: input.details.allowedPackBrands,
            allowedPackSizes: input.details.allowedPackSizes,
            visibility: input.details.visibility,
            status: input.details.status,
          })
          .where(eq(product.id, existing.id));
        await tx
          .delete(productImage)
          .where(eq(productImage.productId, existing.id));
        if (input.details.additionalImages.length > 0) {
          await tx.insert(productImage).values(
            input.details.additionalImages.map((imageUrl) => ({
              productId: existing.id,
              imageUrl,
            })),
          );
        }
        return { productId: existing.id };
      });
      const recalculatedOrderIds = await recalculateOffersForShopProduct(
        result.productId,
        shopId,
      );
      for (const orderId of recalculatedOrderIds) {
        context.realtime.emitToOrder(orderId, "open-order:offer-updated", {
          orderId,
          reason: "retailer_exchange_configuration_changed",
        });
      }
      return {
        ...result,
        recalculatedOpenOrders: recalculatedOrderIds.length,
      };
    }),
};
