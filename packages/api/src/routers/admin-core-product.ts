import { db } from "@bikalpo-project/db";
import {
  BRAND_CREATION_MODES,
  countAddableBrands,
} from "@bikalpo-project/db/brand-creation";
import {
  brand,
  category,
  coreProductIdentity,
  product,
  productType,
  subCategory,
} from "@bikalpo-project/db/schema";
import { ORPCError } from "@orpc/server";
import { and, desc, eq, ilike, isNotNull, type SQL, sql } from "drizzle-orm";
import { z } from "zod";
import { adminProcedure } from "../index";
import {
  assignCoreProductCode,
  syncProductsToCoreProduct,
} from "./helpers/core-catalog-code";
import { assertCatalogNameLength } from "./helpers/catalog-name-limits";
import { globalCatalogOnly } from "./helpers/catalog-owner";
import { SKU_SEGMENT_DIGITS } from "./helpers/generate-sku";
import { setCoreProductShortCode } from "./helpers/sellable-sku";

// === Input Schemas ===

const createCoreProductSchema = z.object({
  sku: z.string().optional(),
  /** SKU short code; generated from the name when empty. */
  shortCode: z.string().trim().max(6).optional(),
  name: z.string().min(1),
  slug: z.string().min(1),
  description: z.string().optional(),
  image: z.string().min(1),
  categoryId: z.number().int(),
  subCategoryId: z.number().int().optional().nullable(),
  isActive: z.boolean().default(true),
  brandCreationMode: z.enum(BRAND_CREATION_MODES).default("batch"),
});

const updateCoreProductSchema = createCoreProductSchema.extend({
  id: z.number().int(),
  brandCreationMode: z.enum(BRAND_CREATION_MODES).optional(),
});

const listCoreProductsSchema = z.object({
  search: z.string().optional(),
  categoryId: z.number().int().optional(),
  subCategoryId: z.number().int().optional(),
  typeId: z.number().int().optional(),
  status: z.enum(["all", "active", "inactive"]).default("all"),
});

export const adminCoreProductRouter = {
  /**
   * List all core product identities with filters
   */
  getAll: adminProcedure
    .route({
      method: "POST",
      path: "/admin/core-products",
      tags: ["Admin Core Products"],
      summary: "List core products",
      description: "List all core product identities with optional filters",
    })
    .input(listCoreProductsSchema)
    .handler(async ({ input }) => {
      const conditions: SQL[] = [
        eq(coreProductIdentity.creatorSource, "admin"),
      ];

      if (input.search?.trim()) {
        const s = `%${input.search.trim()}%`;
        conditions.push(ilike(coreProductIdentity.name, s));
      }
      if (input.categoryId) {
        conditions.push(eq(coreProductIdentity.categoryId, input.categoryId));
      }
      if (input.subCategoryId) {
        conditions.push(
          eq(coreProductIdentity.subCategoryId, input.subCategoryId),
        );
      }
      if (input.typeId) {
        conditions.push(
          sql`${coreProductIdentity.categoryId} in (select id from category where type_id = ${input.typeId})`,
        );
      }
      if (input.status !== "all") {
        conditions.push(
          eq(coreProductIdentity.isActive, input.status === "active"),
        );
      }

      const where = conditions.length > 0 ? and(...conditions) : undefined;

      const results = await db.query.coreProductIdentity.findMany({
        where,
        orderBy: [desc(coreProductIdentity.createdAt)],
        with: {
          category: {
            columns: {
              id: true,
              name: true,
              slug: true,
              typeId: true,
              skuCode: true,
            },
            with: {
              type: { columns: { id: true, name: true, skuCode: true } },
            },
          },
          subCategory: {
            columns: { id: true, name: true, skuCode: true },
          },
        },
      });

      // Actual Product rows, including inactive rows, are the source of truth.
      // An inactive Product still owns its brand and must be managed/reactivated
      // instead of being offered as a duplicate Add operation.
      const [configRows, activeBrands] = await Promise.all([
        db
          .select({
            productId: product.id,
            coreProductId: product.coreProductId,
            brandId: product.brandId,
          })
          .from(product)
          .where(
            and(
              eq(product.creatorSource, "admin"),
              isNotNull(product.coreProductId),
            ),
          ),
        db.query.brand.findMany({
          where: and(eq(brand.isActive, true), globalCatalogOnly(brand)),
          columns: { id: true },
        }),
      ]);
      // Brand → its admin product, so Create Product can open the product
      // a brand already has instead of adding it twice.
      const configuredBrandsByCore = new Map<number, Map<number, number>>();
      for (const row of configRows) {
        if (row.coreProductId == null || row.brandId == null) continue;
        const configured =
          configuredBrandsByCore.get(row.coreProductId) ??
          new Map<number, number>();
        configured.set(row.brandId, row.productId);
        configuredBrandsByCore.set(row.coreProductId, configured);
      }
      const activeBrandIds = activeBrands.map((row) => row.id);

      const coreProducts = results.map((cp) => {
        const brandProducts =
          configuredBrandsByCore.get(cp.id) ?? new Map<number, number>();
        const configuredBrandIds = [...brandProducts.keys()];
        return {
          ...cp,
          // "Configured" = at least one admin product exists (any status),
          // which is the true source of truth for the listing action.
          hasConfiguration: configuredBrandIds.length > 0,
          configuredBrandIds,
          configuredBrandProducts: [...brandProducts].map(
            ([brandId, productId]) => ({ brandId, productId }),
          ),
          configuredBrandCount: configuredBrandIds.length,
          addableBrandCount: countAddableBrands(
            activeBrandIds,
            configuredBrandIds,
          ),
        };
      });

      return { coreProducts };
    }),

  /**
   * Get a single core product identity by ID
   */
  getById: adminProcedure
    .route({
      method: "POST",
      path: "/admin/core-products/detail",
      tags: ["Admin Core Products"],
      summary: "Get core product by ID",
      description: "Get full details of a core product identity",
    })
    .input(z.object({ id: z.number().int() }))
    .handler(async ({ input }) => {
      const result = await db.query.coreProductIdentity.findFirst({
        where: eq(coreProductIdentity.id, input.id),
        with: {
          category: {
            columns: { id: true, name: true, slug: true, typeId: true },
            with: {
              type: { columns: { id: true, name: true, skuCode: true } },
            },
          },
          subCategory: {
            columns: { id: true, name: true },
          },
        },
      });

      if (!result) {
        throw new ORPCError("NOT_FOUND", {
          message: "Core product identity not found",
        });
      }

      // "Configured" = at least one admin product exists for this core
      // (any status), matching the Add vs Edit rule used in the list.
      const existingProduct = await db.query.product.findFirst({
        where: and(
          eq(product.coreProductId, result.id),
          eq(product.creatorSource, "admin"),
        ),
        columns: { id: true },
      });

      const configuredProducts = await db.query.product.findMany({
        where: eq(product.coreProductId, result.id),
        columns: {
          id: true,
          name: true,
          status: true,
          creatorSource: true,
          brandId: true,
        },
        with: {
          brand: {
            columns: { id: true, name: true, logo: true, isActive: true },
          },
          variantPrices: {
            columns: { id: true, isActive: true },
            with: {
              variantOption: {
                columns: {
                  id: true,
                  name: true,
                  unit: true,
                  size: true,
                  variantType: true,
                  skuCode: true,
                },
              },
            },
          },
        },
      });

      const brandMap = new Map<
        number,
        {
          id: number;
          name: string;
          logo: string | null;
          isActive: boolean;
          productCount: number;
        }
      >();
      const variantMap = new Map<
        number,
        {
          id: number;
          name: string;
          unit: string;
          size: string | null;
          variantType: "pack" | "loose";
          skuCode: string | null;
          productCount: number;
        }
      >();

      for (const configuredProduct of configuredProducts) {
        if (configuredProduct.brand) {
          const current = brandMap.get(configuredProduct.brand.id);
          brandMap.set(configuredProduct.brand.id, {
            ...configuredProduct.brand,
            productCount: (current?.productCount ?? 0) + 1,
          });
        }
        for (const price of configuredProduct.variantPrices) {
          if (!price.isActive) continue;
          const option = price.variantOption;
          const current = variantMap.get(option.id);
          variantMap.set(option.id, {
            ...option,
            productCount: (current?.productCount ?? 0) + 1,
          });
        }
      }

      const configuredBrands = [...brandMap.values()].sort(
        (a, b) =>
          b.productCount - a.productCount || a.name.localeCompare(b.name),
      );
      const variantOptions = [...variantMap.values()].sort((a, b) =>
        a.name.localeCompare(b.name),
      );

      // Only admin's own products take a brand: a seller's Bashundhara must
      // not stop admin from adding Bashundhara.
      const adminBrandProducts = configuredProducts.flatMap((row) =>
        row.creatorSource === "admin" && row.brandId != null
          ? [{ brandId: row.brandId, productId: row.id }]
          : [],
      );

      return {
        coreProduct: {
          ...result,
          hasConfiguration: Boolean(existingProduct),
          configuredProducts,
          configuredBrands,
          configuredBrandIds: adminBrandProducts.map((row) => row.brandId),
          configuredBrandProducts: adminBrandProducts,
          variantOptions,
          packVariantCount: variantOptions.filter(
            (option) => option.variantType === "pack",
          ).length,
          looseVariantCount: variantOptions.filter(
            (option) => option.variantType === "loose",
          ).length,
          topBrand: configuredBrands[0] ?? null,
        },
      };
    }),

  /**
   * Create a new core product identity
   */
  create: adminProcedure
    .route({
      method: "POST",
      path: "/admin/core-products/create",
      tags: ["Admin Core Products"],
      summary: "Create core product",
      description: "Create a new core product identity with brands",
    })
    .input(createCoreProductSchema)
    .handler(async ({ input, context }) => {
      const identityData = input;
      assertCatalogNameLength("productName", identityData.name);

      const activeCategory = await db.query.category.findFirst({
        where: and(
          eq(category.id, identityData.categoryId),
          eq(category.isActive, true),
        ),
        columns: { id: true, typeId: true },
      });
      const activeType = activeCategory?.typeId
        ? await db.query.productType.findFirst({
            where: and(
              eq(productType.id, activeCategory.typeId),
              eq(productType.isActive, true),
            ),
            columns: { id: true },
          })
        : null;
      const activeSubCategory = identityData.subCategoryId
        ? await db.query.subCategory.findFirst({
            where: and(
              eq(subCategory.id, identityData.subCategoryId),
              eq(subCategory.categoryId, identityData.categoryId),
              eq(subCategory.isActive, true),
            ),
            columns: { id: true },
          })
        : null;
      if (
        !activeCategory ||
        !activeType ||
        (identityData.subCategoryId && !activeSubCategory)
      ) {
        throw new ORPCError("BAD_REQUEST", {
          message:
            "Core Identities can only be created under an active Type, Category, and Sub Category path.",
        });
      }

      // Check uniqueness for name
      const existingName = await db.query.coreProductIdentity.findFirst({
        where: sql`lower(${coreProductIdentity.name}) = lower(${identityData.name.trim()})`,
        columns: { id: true, name: true },
      });
      if (existingName) {
        throw new ORPCError("CONFLICT", {
          message: `A product named "${existingName.name}" already exists. Product names must be unique.`,
        });
      }

      // Allocate the core code and permanent catalog code in the same
      // transaction as the insert so concurrent creates cannot collide.
      const { shortCode, ...coreData } = identityData;
      const created = await db.transaction(async (tx) => {
        const database = tx as unknown as typeof db;
        const { sku, catalogCode } = await assignCoreProductCode(database, {
          categoryId: coreData.categoryId,
          subCategoryId: coreData.subCategoryId,
          requestedSku: coreData.sku,
        });
        const [row] = await database
          .insert(coreProductIdentity)
          .values({
            ...coreData,
            sku,
            catalogCode,
            subCategoryId: coreData.subCategoryId || null,
            createdById: context.session.user.id,
            creatorSource: "admin",
          })
          .returning();
        await setCoreProductShortCode(database, row!.id, shortCode);
        return row;
      });

      if (!created) {
        throw new ORPCError("INTERNAL_SERVER_ERROR", {
          message: "Failed to create core product identity",
        });
      }

      return { message: "Core product created successfully", id: created.id };
    }),

  /**
   * Update a core product identity
   */
  update: adminProcedure
    .route({
      method: "PUT",
      path: "/admin/core-products/update",
      tags: ["Admin Core Products"],
      summary: "Update core product",
      description: "Update core product identity and brands",
    })
    .input(updateCoreProductSchema)
    .handler(async ({ input }) => {
      const { id, brandCreationMode, ...updateData } = input;

      // Check existence
      const existing = await db.query.coreProductIdentity.findFirst({
        where: eq(coreProductIdentity.id, id),
        columns: {
          id: true,
          name: true,
          sku: true,
          categoryId: true,
          subCategoryId: true,
        },
      });
      if (!existing) {
        throw new ORPCError("NOT_FOUND", {
          message: "Core product identity not found",
        });
      }
      assertCatalogNameLength("productName", updateData.name, existing.name);

      // Check uniqueness for name (exclude self), ignoring case
      const existingName = await db.query.coreProductIdentity.findFirst({
        where: and(
          sql`lower(${coreProductIdentity.name}) = lower(${updateData.name.trim()})`,
          sql`${coreProductIdentity.id} != ${id}`,
        ),
        columns: { id: true, name: true },
      });
      if (existingName) {
        throw new ORPCError("CONFLICT", {
          message: `A product named "${existingName.name}" already exists. Product names must be unique.`,
        });
      }

      const { sku: requestedSku, shortCode, ...identityData } = updateData;
      const subCategoryId = identityData.subCategoryId || null;
      const requestedCode = requestedSku?.trim()
        ? requestedSku.trim().padStart(SKU_SEGMENT_DIGITS.coreProduct, "0")
        : existing.sku;
      const codeChanged =
        identityData.categoryId !== existing.categoryId ||
        subCategoryId !== existing.subCategoryId ||
        requestedCode !== existing.sku;

      await db.transaction(async (tx) => {
        const database = tx as unknown as typeof db;
        let code: { sku: string; catalogCode: string } | undefined;
        if (codeChanged) {
          // The catalog ID encodes the classification, so a reclassified core
          // product gets a new ID and its products follow it below.
          code = await assignCoreProductCode(database, {
            categoryId: identityData.categoryId,
            subCategoryId,
            requestedSku: requestedCode !== existing.sku ? requestedCode : null,
            excludeCoreProductId: id,
          });
        }

        await database
          .update(coreProductIdentity)
          .set({
            ...identityData,
            ...(brandCreationMode ? { brandCreationMode } : {}),
            ...(code ?? {}),
            subCategoryId,
          })
          .where(eq(coreProductIdentity.id, id));
        if (code) {
          await syncProductsToCoreProduct(database, {
            id,
            catalogCode: code.catalogCode,
            categoryId: identityData.categoryId,
            subCategoryId,
          });
        }
        await setCoreProductShortCode(database, id, shortCode);
      });

      return { message: "Core product updated successfully" };
    }),

  toggleActive: adminProcedure
    .input(z.object({ id: z.number().int() }))
    .handler(async ({ input }) => {
      const existing = await db.query.coreProductIdentity.findFirst({
        where: eq(coreProductIdentity.id, input.id),
        columns: { id: true, name: true, isActive: true },
      });
      if (!existing) {
        throw new ORPCError("NOT_FOUND", {
          message: "Core Identity not found",
        });
      }
      const [updated] = await db
        .update(coreProductIdentity)
        .set({ isActive: !existing.isActive, updatedAt: new Date() })
        .where(eq(coreProductIdentity.id, input.id))
        .returning({ isActive: coreProductIdentity.isActive });
      return {
        isActive: updated!.isActive,
        message: `${existing.name} ${updated!.isActive ? "enabled" : "disabled"}`,
      };
    }),

  /**
   * Delete a core product identity
   */
  delete: adminProcedure
    .route({
      method: "DELETE",
      path: "/admin/core-products/delete",
      tags: ["Admin Core Products"],
      summary: "Delete core product",
      description: "Delete an unused core product identity",
    })
    .input(z.object({ id: z.number().int() }))
    .handler(async ({ input }) => {
      const existing = await db.query.coreProductIdentity.findFirst({
        where: eq(coreProductIdentity.id, input.id),
        columns: { id: true },
      });
      if (!existing) {
        throw new ORPCError("NOT_FOUND", {
          message: "Core product identity not found",
        });
      }

      const linkedProduct = await db.query.product.findFirst({
        where: eq(product.coreProductId, input.id),
        columns: { id: true },
      });
      if (linkedProduct) {
        throw new ORPCError("CONFLICT", {
          message:
            "This core product cannot be deleted because products have already been created from it. Keep the core identity and deactivate unwanted brand products instead.",
        });
      }

      try {
        await db
          .delete(coreProductIdentity)
          .where(eq(coreProductIdentity.id, input.id));
      } catch (error) {
        const databaseError = error as {
          cause?: { code?: string };
          code?: string;
        };
        if (
          databaseError.code === "23503" ||
          databaseError.cause?.code === "23503"
        ) {
          throw new ORPCError("CONFLICT", {
            message: "This core product is still in use and cannot be deleted.",
          });
        }
        throw error;
      }

      return { message: "Core product deleted successfully" };
    }),
};
