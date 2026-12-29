import { db } from "@bikalpo-project/db";
import type { BrandCreationMode } from "@bikalpo-project/db/brand-creation";
import {
  brand,
  catalogApprovalRequest,
  category,
  coreProductIdentity,
  product,
  productType,
  subCategory,
  variantOption,
} from "@bikalpo-project/db/schema";
import { ORPCError } from "@orpc/server";
import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import {
  assertCatalogNameLength,
  assertNoBrandInName,
} from "./catalog-name-limits";
import {
  type CatalogOwner,
  coreVisibleToOwner,
  findOrCreateStoreBrand,
  visibleToOwner,
} from "./catalog-owner";
import { assignCoreProductCode } from "./core-catalog-code";
import { nextSkuCode } from "./generate-sku";
import { withCoreTypeRuleSettings } from "./product-type-rules";
import { ensureCoreProductShortCode } from "./sellable-sku";
import {
  createStructuredVariantOption,
  variantDefinitionInputSchema,
} from "./structured-variant-option";
import { isConcreteVariantOption } from "./sync-generated-variants";

/** Seller "Create brand" from the Create Product brand picker. */
export const createStoreBrandInput = z.object({
  name: z.string().trim().min(2).max(100),
});

/**
 * Seller "+ variant" from Create Product, scoped to the core product, or to
 * the chosen category while the Product Name is not saved yet.
 */
export const createStoreVariantInput = z
  .object({
    coreProductId: z.number().int().positive().optional(),
    categoryId: z.number().int().positive().optional(),
    definition: variantDefinitionInputSchema,
    displayAlias: z.string().trim().max(100).optional(),
  })
  .refine((input) => input.coreProductId || input.categoryId, {
    message: "Select a category first",
  });

export async function createStoreBrand(
  owner: CatalogOwner,
  input: z.infer<typeof createStoreBrandInput>,
) {
  const result = await findOrCreateStoreBrand(db, owner, input.name);
  return {
    brand: {
      id: result.brand.id,
      name: result.brand.name,
      slug: result.brand.slug,
      logo: result.brand.logo,
      isActive: result.brand.isActive,
      ownerType: result.brand.ownerType,
      ownerId: result.brand.ownerId,
    },
    created: result.created,
  };
}

/**
 * Store-only variant for this seller, created directly (no admin request).
 * It is scoped to the core product's type and category, and a matching
 * variant the store can already use is returned instead of a duplicate.
 */
export async function createStoreVariant(
  owner: CatalogOwner,
  input: z.infer<typeof createStoreVariantInput>,
) {
  const core = input.coreProductId
    ? await db.query.coreProductIdentity.findFirst({
        where: (row, { eq }) => eq(row.id, input.coreProductId!),
        columns: { id: true, categoryId: true },
        with: { category: { columns: { typeId: true } } },
      })
    : await db.query.category
        .findFirst({
          where: (row, { eq }) => eq(row.id, input.categoryId!),
          columns: { id: true, typeId: true },
        })
        .then((row) =>
          row
            ? { id: 0, categoryId: row.id, category: { typeId: row.typeId } }
            : undefined,
        );
  const typeId = core?.category?.typeId;
  if (!core || !typeId) {
    throw new ORPCError("NOT_FOUND", {
      message: input.coreProductId
        ? "Product not found"
        : "This category has no Product Type",
    });
  }
  const option = await createStructuredVariantOption(
    {
      definition: input.definition,
      displayAlias: input.displayAlias,
      typeId,
      categoryId: core.categoryId,
      sortOrder: 0,
    },
    db,
    { owner, reuseExisting: true },
  );
  if (!isConcreteVariantOption(option)) {
    throw new ORPCError("BAD_REQUEST", {
      message: "Enter a size and unit for this variant",
    });
  }
  return option;
}

/** Create Product's form setup before the Product Name is saved. */
export const storeDraftConfigurationInput = z.object({
  categoryId: z.number().int().positive().nullish(),
  subCategoryId: z.number().int().positive().nullish(),
});

/**
 * What the seller's Create Product form needs for a product name that is
 * not saved yet: the category's type rules, the variants that fit it and the
 * brands. Same shape as the saved-core configuration, with no preset and no
 * products. The page puts the typed name on `core`; nothing is written.
 */
export async function storeDraftConfiguration(
  owner: CatalogOwner,
  input: z.infer<typeof storeDraftConfigurationInput>,
  brandCreationMode: BrandCreationMode,
) {
  const [categoryRow, subCategoryRow, brands, allVariantOptions] =
    await Promise.all([
      input.categoryId
        ? db.query.category.findFirst({
            where: eq(category.id, input.categoryId),
            with: { type: { with: { ruleSettings: true } } },
          })
        : undefined,
      input.subCategoryId && input.categoryId
        ? db.query.subCategory.findFirst({
            where: and(
              eq(subCategory.id, input.subCategoryId),
              eq(subCategory.categoryId, input.categoryId),
            ),
          })
        : undefined,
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
  if (input.categoryId && !categoryRow) {
    throw new ORPCError("NOT_FOUND", { message: "Category not found" });
  }
  const typeId = categoryRow?.typeId ?? null;
  const categoryId = categoryRow?.id ?? null;
  const variantOptions = allVariantOptions.filter(
    (option) =>
      ((option.typeId === null && option.categoryId === null) ||
        (typeId !== null &&
          option.typeId === typeId &&
          (option.categoryId === null || option.categoryId === categoryId))) &&
      isConcreteVariantOption(option),
  );

  return {
    core: {
      ...withCoreTypeRuleSettings({
        id: 0,
        name: "",
        slug: "",
        image: null,
        categoryId,
        subCategoryId: subCategoryRow?.id ?? null,
        category: categoryRow ?? null,
        subCategory: subCategoryRow ?? null,
      }),
      brandCreationMode,
    },
    version: null,
    sourceAdminTemplateVersion: null,
    defaults: null,
    adminDefaults: null,
    adminPreset: { available: false, templateVersion: null, brands: [] },
    current: [],
    options: { brands, variantOptions },
    variantAliases: [],
  };
}

/** Create Product "Add" in the Sub category search. */
export const createStoreSubCategoryInput = z.object({
  categoryId: z.number().int().positive(),
  name: z.string().trim().min(2).max(100),
});

/** Create Product "Add" in the Product Name search. */
export const createStoreCoreProductInput = z.object({
  categoryId: z.number().int().positive(),
  subCategoryId: z.number().int().positive().nullish(),
  name: z.string().trim().min(2).max(150),
  /** The person kept a brand word in the name ("Fresh Milk"). */
  keepBrandInName: z.boolean().optional(),
});

function catalogSlug(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function tidyName(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

/** Core products this store already sells (has a product row for). */
async function ownerCoreProductIds(owner: CatalogOwner) {
  const rows = await db
    .selectDistinct({ id: product.coreProductId })
    .from(product)
    .where(
      and(
        eq(product.creatorSource, owner.ownerType),
        eq(product.createdById, owner.ownerId),
      ),
    );
  return new Set(rows.map((row) => row.id).filter((id) => id != null));
}

/**
 * Type, Category, Sub category and Product Name options for the seller's
 * Create Product pickers. Product names are the admin catalog plus the
 * store's own; `inStore` marks the ones this store already sells.
 */
export async function storeIdentityOptions(owner: CatalogOwner) {
  const [types, categories, subCategories, cores, inStore] = await Promise.all([
    db.query.productType.findMany({
      where: eq(productType.isActive, true),
      orderBy: [asc(productType.displayOrder), asc(productType.name)],
      columns: { id: true, name: true },
    }),
    db.query.category.findMany({
      where: eq(category.isActive, true),
      orderBy: [asc(category.displayOrder), asc(category.name)],
      columns: { id: true, name: true, typeId: true },
    }),
    db.query.subCategory.findMany({
      where: eq(subCategory.isActive, true),
      orderBy: [asc(subCategory.displayOrder), asc(subCategory.name)],
      columns: { id: true, name: true, categoryId: true },
    }),
    db.query.coreProductIdentity.findMany({
      where: and(
        eq(coreProductIdentity.isActive, true),
        coreVisibleToOwner(owner),
      ),
      orderBy: [asc(coreProductIdentity.name)],
      columns: { id: true, name: true, categoryId: true, subCategoryId: true },
    }),
    ownerCoreProductIds(owner),
  ]);
  const coreProducts = cores.map((core) => ({
    ...core,
    inStore: inStore.has(core.id),
  }));
  return { types, categories, subCategories, coreProducts };
}

async function assertActiveCategory(categoryId: number) {
  const row = await db.query.category.findFirst({
    where: and(eq(category.id, categoryId), eq(category.isActive, true)),
    columns: { id: true },
    with: { type: { columns: { isActive: true } } },
  });
  if (!row || !row.type?.isActive) {
    throw new ORPCError("BAD_REQUEST", {
      message: "Choose an active category first",
    });
  }
}

/**
 * A sub category typed in the seller's search. Sub categories are shared
 * (they have no store owner), so one with the same name in the category is
 * reused; otherwise it is added the way admin adds one.
 */
export async function createStoreSubCategory(
  input: z.infer<typeof createStoreSubCategoryInput>,
) {
  const name = tidyName(input.name);
  await assertActiveCategory(input.categoryId);
  const existing = await db.query.subCategory.findFirst({
    where: and(
      eq(subCategory.categoryId, input.categoryId),
      sql`lower(${subCategory.name}) = lower(${name})`,
    ),
    columns: { id: true, name: true, categoryId: true, isActive: true },
  });
  if (existing) {
    if (!existing.isActive) {
      throw new ORPCError("CONFLICT", {
        message: `${existing.name} exists but is turned off. Ask admin to turn it on.`,
      });
    }
    return { subCategory: existing, created: false };
  }
  assertCatalogNameLength("subCategory", name);

  const base = catalogSlug(name) || "sub-category";
  return db.transaction(async (tx) => {
    const database = tx as unknown as typeof db;
    let slug = base;
    for (let attempt = 2; attempt < 50; attempt += 1) {
      const taken = await database.query.subCategory.findFirst({
        where: eq(subCategory.slug, slug),
        columns: { id: true },
      });
      if (!taken) break;
      slug = `${base}-${attempt}`.slice(0, 100);
    }
    const skuCode = await nextSkuCode(
      subCategory,
      subCategory.skuCode,
      2,
      sql`${subCategory.categoryId} = ${input.categoryId}`,
      database,
    );
    const [created] = await database
      .insert(subCategory)
      .values({ name, slug, categoryId: input.categoryId, skuCode })
      .returning({
        id: subCategory.id,
        name: subCategory.name,
        categoryId: subCategory.categoryId,
        isActive: subCategory.isActive,
      });
    if (!created) {
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message: "The sub category could not be added",
      });
    }
    return { subCategory: created, created: true };
  });
}

/**
 * A product name typed in the seller's Create Product: a store-only core
 * product (like store brands and sizes) that only this store sees.
 *
 * Product names are unique across the platform (client 2026-12-08), so an
 * existing name is not created again: the page opens that product so the
 * store adds its brand to it. The one reuse: a name this store added earlier but never
 * set up, so an abandoned Create Product doesn't lock the store out of it.
 */
export async function createStoreCoreProduct(
  owner: CatalogOwner,
  input: z.infer<typeof createStoreCoreProductInput>,
) {
  const name = tidyName(input.name);
  const slug = catalogSlug(name);
  if (!slug) {
    throw new ORPCError("BAD_REQUEST", {
      message: "Enter a product name with letters or numbers",
    });
  }
  assertCatalogNameLength("productName", name);
  const brandNames = await db.query.brand.findMany({
    where: and(eq(brand.isActive, true), visibleToOwner(brand, owner)),
    columns: { name: true },
  });
  assertNoBrandInName(
    name,
    brandNames.map((row) => row.name),
    input.keepBrandInName,
  );
  await assertActiveCategory(input.categoryId);
  const subCategoryId = input.subCategoryId ?? null;
  if (subCategoryId) {
    const sub = await db.query.subCategory.findFirst({
      where: and(
        eq(subCategory.id, subCategoryId),
        eq(subCategory.categoryId, input.categoryId),
        eq(subCategory.isActive, true),
      ),
      columns: { id: true },
    });
    if (!sub) {
      throw new ORPCError("BAD_REQUEST", {
        message: "That sub category is not in the chosen category",
      });
    }
  }

  const sameName = await db.query.coreProductIdentity.findFirst({
    where: sql`lower(${coreProductIdentity.name}) = lower(${name}) or ${coreProductIdentity.slug} = ${slug}`,
    columns: {
      id: true,
      name: true,
      categoryId: true,
      subCategoryId: true,
      isActive: true,
      creatorSource: true,
      createdById: true,
    },
  });
  if (sameName) {
    const ownDraft =
      sameName.isActive &&
      sameName.creatorSource === owner.ownerType &&
      sameName.createdById === owner.ownerId &&
      !(await ownerCoreProductIds(owner)).has(sameName.id);
    if (ownDraft) {
      return {
        coreProduct: {
          id: sameName.id,
          name: sameName.name,
          categoryId: sameName.categoryId,
          subCategoryId: sameName.subCategoryId,
        },
        created: false,
      };
    }
    throw new ORPCError("CONFLICT", {
      message:
        sameName.creatorSource === "admin" ||
        sameName.createdById === owner.ownerId
          ? `"${sameName.name}" already exists. Choose it in Product Name to add your brand to it.`
          : `Another store added "${sameName.name}" and admin has not approved it yet. Once it is approved, you can add your brand to it.`,
    });
  }

  return db.transaction(async (tx) => {
    const database = tx as unknown as typeof db;
    const { sku, catalogCode } = await assignCoreProductCode(database, {
      categoryId: input.categoryId,
      subCategoryId,
    });
    const [created] = await database
      .insert(coreProductIdentity)
      .values({
        sku,
        catalogCode,
        name,
        slug,
        image: "",
        categoryId: input.categoryId,
        subCategoryId,
        createdById: owner.ownerId,
        creatorSource: owner.ownerType,
        isActive: true,
        brandCreationMode: "batch",
      })
      .returning({
        id: coreProductIdentity.id,
        name: coreProductIdentity.name,
        categoryId: coreProductIdentity.categoryId,
        subCategoryId: coreProductIdentity.subCategoryId,
      });
    if (!created) {
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message: "The product name could not be added",
      });
    }
    await ensureCoreProductShortCode(database, created.id);
    return { coreProduct: created, created: true };
  });
}

/**
 * A product a seller creates goes to admin for approval (client 2026-12-08,
 * Phase 4). It shows in the seller's own store at once; the first save sends
 * one request, and admin's approval moves it into the Product Catalog. A
 * product already in the catalog, someone else's, or already requested
 * (whatever the answer) sends nothing.
 */
export async function requestStoreProductApproval(
  owner: CatalogOwner,
  coreProductId: number,
  requestedBy: string,
) {
  const core = await db.query.coreProductIdentity.findFirst({
    where: eq(coreProductIdentity.id, coreProductId),
    columns: {
      id: true,
      name: true,
      categoryId: true,
      subCategoryId: true,
      creatorSource: true,
      createdById: true,
    },
    with: { category: { columns: { typeId: true } } },
  });
  if (
    !core ||
    core.creatorSource !== owner.ownerType ||
    core.createdById !== owner.ownerId
  ) {
    return null;
  }
  const existing = await db.query.catalogApprovalRequest.findFirst({
    where: and(
      eq(catalogApprovalRequest.requestType, "core_product"),
      sql`(${catalogApprovalRequest.payload}->>'coreProductId')::int = ${core.id}`,
    ),
    columns: { id: true },
  });
  if (existing) return null;
  const [created] = await db
    .insert(catalogApprovalRequest)
    .values({
      requestType: "core_product",
      status: "pending",
      requestedBy,
      payload: {
        coreProductId: core.id,
        name: core.name,
        typeId: core.category?.typeId ?? null,
        categoryId: core.categoryId,
        subCategoryId: core.subCategoryId ?? null,
      },
    })
    .returning({ id: catalogApprovalRequest.id });
  return created ?? null;
}
