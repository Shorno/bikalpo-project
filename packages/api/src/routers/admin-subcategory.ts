import { db } from "@bikalpo-project/db";
import {
  category,
  coreProductIdentity,
  product,
  subCategory,
} from "@bikalpo-project/db/schema";
import { ORPCError } from "@orpc/server";
import { and, asc, countDistinct, eq, isNotNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { adminProcedure } from "../index";
import { refreshCoreCatalogCodes } from "./helpers/core-catalog-code";
import { assertCatalogNameLength } from "./helpers/catalog-name-limits";
import { nextSkuCode } from "./helpers/generate-sku";

const createSubcategoryInput = z.object({
  name: z.string().min(2).max(100).trim(),
  slug: z
    .string()
    .min(2)
    .max(100)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .trim(),
  image: z.string().max(255).optional(),
  isActive: z.boolean().default(true),
  displayOrder: z.number().int().min(0).default(0),
  categoryId: z.number().int(),
});

const updateSubcategoryInput = z.object({
  id: z.number().int(),
  name: z.string().min(2).max(100).trim(),
  slug: z
    .string()
    .min(2)
    .max(100)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .trim()
    .optional(),
  image: z.string().max(255).optional(),
  isActive: z.boolean().optional(),
  displayOrder: z.number().int().min(0).optional(),
  categoryId: z.number().int(),
});

async function assertSubcategoryNameIsUnique(
  name: string,
  categoryId: number,
  excludeId?: number,
) {
  const normalizedName = name.trim().toLowerCase();
  const nameMatches = sql`lower(trim(${subCategory.name})) = ${normalizedName}`;
  const duplicate = await db.query.subCategory.findFirst({
    where: and(
      eq(subCategory.categoryId, categoryId),
      nameMatches,
      excludeId === undefined ? undefined : ne(subCategory.id, excludeId),
    ),
    columns: { id: true },
  });

  if (duplicate) {
    throw new ORPCError("CONFLICT", {
      message: `A Sub Category named "${name.trim()}" already exists under this Category.`,
    });
  }
}

async function assertCategoryIsActive(categoryId: number) {
  const activeCategory = await db.query.category.findFirst({
    where: and(eq(category.id, categoryId), eq(category.isActive, true)),
    columns: { id: true },
    with: { type: { columns: { isActive: true } } },
  });

  if (!activeCategory?.type?.isActive) {
    throw new ORPCError("BAD_REQUEST", {
      message:
        "Select a Category with an active Type before saving the Sub Category.",
    });
  }
}

export const adminSubcategoryRouter = {
  /**
   * Get ALL subcategories globally with parent category and type info
   */
  getAllGlobal: adminProcedure.handler(async () => {
    return db.query.subCategory.findMany({
      with: {
        category: {
          columns: { id: true, name: true, typeId: true },
          with: {
            type: { columns: { id: true, name: true } },
          },
        },
      },
      orderBy: [asc(subCategory.displayOrder), asc(subCategory.name)],
    });
  }),

  /**
   * Get single subcategory by ID with products, brands, variants
   */
  getById: adminProcedure
    .input(z.object({ id: z.number().int() }))
    .handler(async ({ input }) => {
      const sub = await db.query.subCategory.findFirst({
        where: eq(subCategory.id, input.id),
        with: {
          category: {
            columns: { id: true, name: true, typeId: true },
            with: {
              type: { columns: { id: true, name: true } },
            },
          },
        },
      });

      if (!sub) {
        throw new Error("Subcategory not found");
      }

      // Get products under this subcategory
      const products = await db.query.product.findMany({
        where: eq(product.subCategoryId, input.id),
        columns: {
          id: true,
          name: true,
          slug: true,
          size: true,
          status: true,
          image: true,
        },
        with: {
          brand: { columns: { id: true, name: true } },
          variants: {
            columns: { id: true, unitLabel: true, sku: true, packType: true },
          },
        },
        orderBy: [asc(product.name)],
      });

      const coreProducts = await db.query.coreProductIdentity.findMany({
        where: eq(coreProductIdentity.subCategoryId, input.id),
        columns: {
          id: true,
          name: true,
          sku: true,
          isActive: true,
        },
        orderBy: [asc(coreProductIdentity.name)],
      });
      const [sellerUsageRows, activeSellerUsageRows] = await Promise.all([
        db
          .select({ value: countDistinct(product.createdById) })
          .from(product)
          .where(
            and(
              eq(product.subCategoryId, input.id),
              ne(product.creatorSource, "admin"),
              isNotNull(product.createdById),
            ),
          ),
        db
          .select({ value: countDistinct(product.createdById) })
          .from(product)
          .where(
            and(
              eq(product.subCategoryId, input.id),
              eq(product.status, "active"),
              ne(product.creatorSource, "admin"),
              isNotNull(product.createdById),
            ),
          ),
      ]);

      // Extract unique brands
      const brandsMap = new Map<number, string>();
      for (const p of products) {
        if (p.brand) {
          brandsMap.set(p.brand.id, p.brand.name);
        }
      }
      const brands = Array.from(brandsMap.entries()).map(([id, name]) => ({
        id,
        name,
      }));

      // Extract unique variants
      const variantsMap = new Map<
        number,
        { unitLabel: string; sku: string | null; packType: string | null }
      >();
      for (const p of products) {
        if (p.variants) {
          for (const v of p.variants) {
            variantsMap.set(v.id, {
              unitLabel: v.unitLabel,
              sku: v.sku,
              packType: v.packType,
            });
          }
        }
      }
      const variants = Array.from(variantsMap.entries()).map(([id, data]) => ({
        id,
        ...data,
      }));

      return {
        subcategory: sub,
        products,
        brands,
        variants,
        coreProducts,
        sellerCount: sellerUsageRows[0]?.value ?? 0,
        activeSellerCount: activeSellerUsageRows[0]?.value ?? 0,
      };
    }),

  getAll: adminProcedure
    .route({
      method: "POST",
      path: "/admin/subcategories/list",
      tags: ["Admin Subcategories"],
      summary: "Get subcategories by category",
      description: "Get all subcategories for a given category",
    })
    .input(z.object({ categoryId: z.number().int() }))
    .handler(async ({ input }) => {
      return db.query.subCategory.findMany({
        where: eq(subCategory.categoryId, input.categoryId),
      });
    }),

  create: adminProcedure
    .route({
      method: "POST",
      path: "/admin/subcategories",
      tags: ["Admin Subcategories"],
      summary: "Create subcategory",
      description: "Create a new subcategory",
    })
    .input(createSubcategoryInput)
    .handler(async ({ input }) => {
      assertCatalogNameLength("subCategory", input.name);
      await Promise.all([
        assertCategoryIsActive(input.categoryId),
        assertSubcategoryNameIsUnique(input.name, input.categoryId),
      ]);
      // Auto-generate next 2-digit skuCode scoped to categoryId
      return db.transaction(async (tx) => {
        const skuCode = await nextSkuCode(
          subCategory,
          subCategory.skuCode,
          2,
          sql`${subCategory.categoryId} = ${input.categoryId}`,
          tx,
        );
        const [result] = await tx
          .insert(subCategory)
          .values({ ...input, skuCode })
          .returning();
        return result;
      });
    }),

  update: adminProcedure
    .route({
      method: "PUT",
      path: "/admin/subcategories/update",
      tags: ["Admin Subcategories"],
      summary: "Update subcategory",
      description: "Update an existing subcategory",
    })
    .input(updateSubcategoryInput)
    .handler(async ({ input }) => {
      const existing = await db.query.subCategory.findFirst({
        where: eq(subCategory.id, input.id),
      });

      if (!existing) {
        throw new ORPCError("NOT_FOUND", {
          message: "Sub Category not found",
        });
      }

      assertCatalogNameLength("subCategory", input.name, existing.name);
      await assertSubcategoryNameIsUnique(
        input.name,
        input.categoryId,
        input.id,
      );
      if (input.categoryId !== existing.categoryId) {
        await assertCategoryIsActive(input.categoryId);
      }

      const { id, ...data } = input;

      await db.transaction(async (tx) => {
        let skuCode: string | undefined;
        if (data.categoryId !== existing.categoryId) {
          // The sub category gets a code under its new Category; its core
          // products move with it and their catalog IDs are re-issued below.
          skuCode = await nextSkuCode(
            subCategory,
            subCategory.skuCode,
            2,
            sql`${subCategory.categoryId} = ${data.categoryId}`,
            tx,
          );
        }

        await tx
          .update(subCategory)
          .set({
            ...data,
            ...(skuCode ? { skuCode } : {}),
            updatedAt: new Date(),
          })
          .where(eq(subCategory.id, id));
        if (skuCode) {
          await tx
            .update(coreProductIdentity)
            .set({ categoryId: data.categoryId })
            .where(eq(coreProductIdentity.subCategoryId, id));
          await refreshCoreCatalogCodes(tx as unknown as typeof db, {
            subCategoryId: id,
          });
        }
      });

      return { message: "Subcategory updated successfully" };
    }),

  toggleActive: adminProcedure
    .input(z.object({ id: z.number().int() }))
    .handler(async ({ input }) => {
      const existing = await db.query.subCategory.findFirst({
        where: eq(subCategory.id, input.id),
        columns: { id: true, name: true, isActive: true },
      });
      if (!existing) {
        throw new ORPCError("NOT_FOUND", { message: "Sub Category not found" });
      }
      const [updated] = await db
        .update(subCategory)
        .set({ isActive: !existing.isActive, updatedAt: new Date() })
        .where(eq(subCategory.id, input.id))
        .returning({ isActive: subCategory.isActive });
      return {
        isActive: updated!.isActive,
        message: `${existing.name} ${updated!.isActive ? "enabled" : "disabled"}`,
      };
    }),

  delete: adminProcedure
    .route({
      method: "DELETE",
      path: "/admin/subcategories/delete",
      tags: ["Admin Subcategories"],
      summary: "Delete subcategory",
      description: "Delete a subcategory",
    })
    .input(z.object({ subcategoryId: z.number().int() }))
    .handler(async ({ input }) => {
      const existing = await db
        .select()
        .from(subCategory)
        .where(eq(subCategory.id, input.subcategoryId))
        .limit(1);

      if (existing.length === 0) throw new Error("Subcategory not found");

      const [linkedProduct, linkedCoreProduct] = await Promise.all([
        db.query.product.findFirst({
          where: eq(product.subCategoryId, input.subcategoryId),
          columns: { id: true },
        }),
        db.query.coreProductIdentity.findFirst({
          where: eq(coreProductIdentity.subCategoryId, input.subcategoryId),
          columns: { id: true },
        }),
      ]);
      if (linkedProduct || linkedCoreProduct) {
        throw new ORPCError("CONFLICT", {
          message:
            "This sub category is still used by Core Identities or products. Disable it instead.",
        });
      }

      await db
        .delete(subCategory)
        .where(eq(subCategory.id, input.subcategoryId));

      return { message: "Subcategory deleted successfully" };
    }),
};
