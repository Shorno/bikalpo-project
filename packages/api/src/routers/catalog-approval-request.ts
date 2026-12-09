import { db } from "@bikalpo-project/db";
import {
  brand,
  catalogApprovalRequest,
  category,
  coreProductIdentity,
  product,
  productType,
  subCategory,
  user,
  variantOption,
} from "@bikalpo-project/db/schema";
import { ORPCError } from "@orpc/server";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { z } from "zod";
import { adminProcedure, catalogRequesterProcedure } from "../index";
import { assignCoreProductCode } from "./helpers/core-catalog-code";
import { globalCatalogOnly } from "./helpers/catalog-owner";
import { nextSkuCode } from "./helpers/generate-sku";
import { shortVariantLabel } from "./helpers/owner-product-list";
import {
  ensureBrandShortCode,
  ensureCoreProductShortCode,
} from "./helpers/sellable-sku";
import {
  createStructuredVariantOption,
  prepareStructuredVariantOption,
  type StructuredVariantOptionInput,
  structuredVariantOptionInputSchema,
} from "./helpers/structured-variant-option";

const requestTypeSchema = z.enum(["brand", "variant_option", "core_product"]);
const requestStatusSchema = z.enum(["pending", "approved", "rejected"]);
const requestDateRangeSchema = z.enum([
  "all",
  "today",
  "last_7_days",
  "last_30_days",
  "this_month",
]);

const brandPayloadSchema = z.object({
  name: z.string().min(2).max(100).trim(),
  slug: z
    .string()
    .min(2)
    .max(100)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .trim(),
  logo: z.string().max(255).optional().nullable(),
  displayOrder: z.number().int().min(0).default(0),
});

const variantPayloadSchema = structuredVariantOptionInputSchema;

const coreProductPayloadSchema = z.object({
  sku: z.string().max(20).optional().nullable(),
  name: z.string().min(1).max(150).trim(),
  slug: z
    .string()
    .min(1)
    .max(150)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .trim(),
  description: z.string().optional().nullable(),
  image: z.string().min(1).max(255),
  typeId: z.number().int(),
  categoryId: z.number().int(),
  subCategoryId: z.number().int().optional().nullable(),
});

/**
 * A product a seller created and saved (Phase 4): it already exists in the
 * seller's store. Approving moves it into the Product Catalog as it is.
 */
const storeProductPayloadSchema = z.object({
  coreProductId: z.number().int(),
  name: z.string().min(1).max(150),
  typeId: z.number().int().nullish(),
  categoryId: z.number().int(),
  subCategoryId: z.number().int().nullish(),
});

const createRequestInput = z.discriminatedUnion("requestType", [
  z.object({ requestType: z.literal("brand"), payload: brandPayloadSchema }),
  z.object({
    requestType: z.literal("variant_option"),
    payload: variantPayloadSchema,
  }),
  z.object({
    requestType: z.literal("core_product"),
    payload: coreProductPayloadSchema,
  }),
]);

const approveRequestInput = z.discriminatedUnion("requestType", [
  z.object({
    id: z.number().int(),
    requestType: z.literal("brand"),
    payload: brandPayloadSchema,
    adminNote: z.string().optional(),
  }),
  z.object({
    id: z.number().int(),
    requestType: z.literal("variant_option"),
    payload: variantPayloadSchema,
    adminNote: z.string().optional(),
  }),
  z.object({
    id: z.number().int(),
    requestType: z.literal("core_product"),
    payload: z.union([storeProductPayloadSchema, coreProductPayloadSchema]),
    adminNote: z.string().optional(),
  }),
]);

const requestListInput = z.object({
  requestType: requestTypeSchema.optional(),
  status: z.union([requestStatusSchema, z.literal("all")]).optional(),
  dateRange: requestDateRangeSchema.optional(),
  search: z.string().optional(),
  limit: z.number().int().min(1).max(100).default(50),
});

function getDateRangeStart(dateRange?: z.infer<typeof requestDateRangeSchema>) {
  if (!dateRange || dateRange === "all") return null;

  const start = new Date();
  if (dateRange === "today") {
    start.setHours(0, 0, 0, 0);
    return start;
  }

  if (dateRange === "this_month") {
    start.setDate(1);
    start.setHours(0, 0, 0, 0);
    return start;
  }

  start.setDate(start.getDate() - (dateRange === "last_7_days" ? 6 : 29));
  start.setHours(0, 0, 0, 0);
  return start;
}

function parsePayload(
  type: z.infer<typeof requestTypeSchema>,
  payload: unknown,
) {
  if (type === "brand") return brandPayloadSchema.parse(payload);
  if (type === "variant_option") return variantPayloadSchema.parse(payload);
  return coreProductPayloadSchema.parse(payload);
}

async function assertCoreProductScope(
  input: z.infer<typeof coreProductPayloadSchema>,
  database = db,
) {
  const cat = await database.query.category.findFirst({
    where: eq(category.id, input.categoryId),
    columns: { id: true, typeId: true },
  });
  if (!cat) {
    throw new ORPCError("BAD_REQUEST", { message: "Category not found" });
  }
  if (cat.typeId !== input.typeId) {
    throw new ORPCError("BAD_REQUEST", {
      message: "Category does not belong to selected type",
    });
  }

  if (input.subCategoryId) {
    const sub = await database.query.subCategory.findFirst({
      where: eq(subCategory.id, input.subCategoryId),
      columns: { id: true, categoryId: true },
    });
    if (!sub) {
      throw new ORPCError("BAD_REQUEST", {
        message: "Sub category not found",
      });
    }
    if (sub.categoryId !== input.categoryId) {
      throw new ORPCError("BAD_REQUEST", {
        message: "Sub category does not belong to selected category",
      });
    }
  }
}

async function createBrandFromPayload(
  input: z.infer<typeof brandPayloadSchema>,
  database = db,
) {
  const duplicate = await database.query.brand.findFirst({
    where: and(
      or(eq(brand.name, input.name), eq(brand.slug, input.slug)),
      globalCatalogOnly(brand),
    ),
    columns: { id: true, name: true, slug: true },
  });
  if (duplicate) {
    throw new ORPCError("CONFLICT", {
      message: "A brand with the same name or slug already exists",
    });
  }

  const skuCode = await nextSkuCode(
    brand,
    brand.skuCode,
    2,
    undefined,
    database,
  );
  const [created] = await database
    .insert(brand)
    .values({
      name: input.name,
      slug: input.slug,
      logo: input.logo || null,
      displayOrder: input.displayOrder,
      skuCode,
    })
    .returning();

  created!.shortCode = await ensureBrandShortCode(database, created!.id);
  return created!;
}

async function createCoreProductFromPayload(
  input: z.infer<typeof coreProductPayloadSchema>,
  database = db,
) {
  await assertCoreProductScope(input, database);

  const duplicate = await database.query.coreProductIdentity.findFirst({
    where: or(
      eq(coreProductIdentity.name, input.name),
      eq(coreProductIdentity.slug, input.slug),
    ),
    columns: { id: true },
  });
  if (duplicate) {
    throw new ORPCError("CONFLICT", {
      message: "A product with the same name already exists",
    });
  }

  const { sku, catalogCode } = await assignCoreProductCode(database, {
    categoryId: input.categoryId,
    subCategoryId: input.subCategoryId,
    requestedSku: input.sku,
  });

  const [created] = await database
    .insert(coreProductIdentity)
    .values({
      sku,
      catalogCode,
      name: input.name,
      slug: input.slug,
      description: input.description || null,
      image: input.image,
      categoryId: input.categoryId,
      subCategoryId: input.subCategoryId || null,
    })
    .returning();

  created!.shortCode = await ensureCoreProductShortCode(database, created!.id);
  return created!;
}

/**
 * Approving a seller's product (Phase 4): the product joins the Product
 * Catalog under its own name and code, so every seller can add it. Its
 * catalog image is the seller's first brand product image when it has none.
 */
async function promoteStoreProduct(
  input: z.infer<typeof storeProductPayloadSchema>,
  database = db,
) {
  const core = await database.query.coreProductIdentity.findFirst({
    where: eq(coreProductIdentity.id, input.coreProductId),
    columns: { id: true, image: true },
  });
  if (!core) {
    throw new ORPCError("NOT_FOUND", {
      message: "This product was deleted by the seller",
    });
  }
  let image = core.image;
  if (!image) {
    const first = await database.query.product.findFirst({
      where: and(
        eq(product.coreProductId, core.id),
        sql`${product.image} <> ''`,
      ),
      columns: { image: true },
      orderBy: [asc(product.id)],
    });
    image = first?.image ?? "";
  }
  const [updated] = await database
    .update(coreProductIdentity)
    .set({ creatorSource: "admin", image })
    .where(eq(coreProductIdentity.id, core.id))
    .returning();
  return updated!;
}

type StoreProductSummary = {
  catalogCode: string;
  inCatalog: boolean;
  products: {
    id: number;
    name: string;
    image: string;
    status: string;
    brandName: string | null;
    variants: string[];
  }[];
};

/** The seller's brand products of each requested product, read live. */
async function storeProductsFor(
  coreProductIds: number[],
): Promise<Map<number, StoreProductSummary>> {
  const result = new Map<number, StoreProductSummary>();
  if (coreProductIds.length === 0) return result;
  const cores = await db.query.coreProductIdentity.findMany({
    where: inArray(coreProductIdentity.id, coreProductIds),
    columns: {
      id: true,
      catalogCode: true,
      creatorSource: true,
      createdById: true,
    },
  });
  const rows = await db.query.product.findMany({
    where: inArray(product.coreProductId, coreProductIds),
    columns: {
      id: true,
      name: true,
      image: true,
      status: true,
      coreProductId: true,
      createdById: true,
    },
    with: {
      brand: { columns: { name: true } },
      variants: {
        columns: { id: true, unitLabel: true, isActive: true },
        with: { sourceVariantOption: true },
      },
    },
    orderBy: [asc(product.id)],
  });
  for (const core of cores) {
    result.set(core.id, {
      catalogCode: core.catalogCode,
      inCatalog: core.creatorSource === "admin",
      // The requesting seller's own brand products only.
      products: rows
        .filter(
          (row) =>
            row.coreProductId === core.id &&
            row.createdById === core.createdById,
        )
        .map((row) => ({
          id: row.id,
          name: row.name,
          image: row.image,
          status: row.status,
          brandName: row.brand?.name ?? null,
          variants: row.variants
            .filter((variant) => variant.isActive)
            .map((variant) =>
              shortVariantLabel(
                variant.sourceVariantOption ?? null,
                variant.unitLabel,
              ),
            ),
        })),
    });
  }
  return result;
}

async function approveCatalogRequest(
  input: z.infer<typeof approveRequestInput>,
  reviewerId: string,
) {
  return db.transaction(async (tx) => {
    const database = tx as unknown as typeof db;
    const request = await database.query.catalogApprovalRequest.findFirst({
      where: eq(catalogApprovalRequest.id, input.id),
    });

    if (!request) {
      throw new ORPCError("NOT_FOUND", { message: "Request not found" });
    }
    if (request.requestType !== input.requestType) {
      throw new ORPCError("BAD_REQUEST", { message: "Request type mismatch" });
    }
    if (request.status !== "pending") {
      throw new ORPCError("BAD_REQUEST", {
        message: "Only pending requests can be approved",
      });
    }

    const created =
      input.requestType === "brand"
        ? await createBrandFromPayload(input.payload, database)
        : input.requestType === "variant_option"
          ? await createStructuredVariantOption(input.payload, database)
          : "coreProductId" in input.payload
            ? await promoteStoreProduct(input.payload, database)
            : await createCoreProductFromPayload(input.payload, database);

    const [updated] = await database
      .update(catalogApprovalRequest)
      .set({
        status: "approved",
        payload: input.payload,
        adminNote: input.adminNote || null,
        reviewedBy: reviewerId,
        reviewedAt: new Date(),
        createdEntityId: created.id,
        createdEntitySnapshot: created,
        updatedAt: new Date(),
      })
      .where(eq(catalogApprovalRequest.id, input.id))
      .returning();

    if (!updated) {
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message: "Failed to mark request as approved",
      });
    }

    return { request: updated, created };
  });
}

export const catalogRequestRouter = {
  getRequestOptions: catalogRequesterProcedure.handler(async () => {
    const [types, categories, subCategories] = await Promise.all([
      db.query.productType.findMany({
        where: eq(productType.isActive, true),
        orderBy: [asc(productType.displayOrder), asc(productType.name)],
        columns: {
          id: true,
          name: true,
          slug: true,
          family: true,
          inventoryBehaviour: true,
        },
      }),
      db.query.category.findMany({
        where: eq(category.isActive, true),
        orderBy: [asc(category.displayOrder), asc(category.name)],
        columns: { id: true, name: true, slug: true, typeId: true },
      }),
      db.query.subCategory.findMany({
        where: eq(subCategory.isActive, true),
        orderBy: [asc(subCategory.displayOrder), asc(subCategory.name)],
        columns: { id: true, name: true, slug: true, categoryId: true },
      }),
    ]);

    return { types, categories, subCategories };
  }),

  createRequest: catalogRequesterProcedure
    .input(createRequestInput)
    .handler(async ({ context, input }) => {
      const payload = parsePayload(input.requestType, input.payload);
      if (input.requestType === "variant_option") {
        await prepareStructuredVariantOption(
          payload as StructuredVariantOptionInput,
        );
      }
      if (input.requestType === "core_product") {
        await assertCoreProductScope(
          payload as z.infer<typeof coreProductPayloadSchema>,
        );
      }

      const [created] = await db
        .insert(catalogApprovalRequest)
        .values({
          requestType: input.requestType,
          requestedBy: context.session.user.id,
          payload,
          status: "pending",
        })
        .returning();

      return {
        request: created!,
        message: "Request submitted for admin review",
      };
    }),

  getMyRequests: catalogRequesterProcedure
    .input(requestListInput.optional())
    .handler(async ({ context, input }) => {
      const filters: z.infer<typeof requestListInput> = {
        limit: 50,
        ...(input ?? {}),
      };
      const conditions: SQL[] = [
        eq(catalogApprovalRequest.requestedBy, context.session.user.id),
      ];
      if (filters.requestType) {
        conditions.push(
          eq(catalogApprovalRequest.requestType, filters.requestType),
        );
      }
      if (filters.status && filters.status !== "all") {
        conditions.push(eq(catalogApprovalRequest.status, filters.status));
      }

      const requests = await db.query.catalogApprovalRequest.findMany({
        where: and(...conditions),
        orderBy: [desc(catalogApprovalRequest.createdAt)],
        limit: filters.limit ?? 50,
      });

      return { requests };
    }),
};

export const adminCatalogApprovalRouter = {
  getRequestOptions: adminProcedure.handler(async () => {
    const [
      types,
      categories,
      subCategories,
      brands,
      variantOptions,
      coreProducts,
    ] = await Promise.all([
      db.query.productType.findMany({
        where: eq(productType.isActive, true),
        orderBy: [asc(productType.displayOrder), asc(productType.name)],
        columns: {
          id: true,
          name: true,
          slug: true,
          family: true,
          inventoryBehaviour: true,
        },
      }),
      db.query.category.findMany({
        where: eq(category.isActive, true),
        orderBy: [asc(category.displayOrder), asc(category.name)],
        columns: { id: true, name: true, slug: true, typeId: true },
      }),
      db.query.subCategory.findMany({
        where: eq(subCategory.isActive, true),
        orderBy: [asc(subCategory.displayOrder), asc(subCategory.name)],
        columns: { id: true, name: true, slug: true, categoryId: true },
      }),
      db.query.brand.findMany({
        where: globalCatalogOnly(brand),
        orderBy: [asc(brand.name)],
        columns: { id: true, name: true, slug: true },
      }),
      db.query.variantOption.findMany({
        where: globalCatalogOnly(variantOption),
        orderBy: [asc(variantOption.sortOrder), asc(variantOption.name)],
        columns: {
          id: true,
          name: true,
          unit: true,
          size: true,
          variantType: true,
          typeId: true,
          categoryId: true,
          definitionKind: true,
          definition: true,
          needsReview: true,
          isActive: true,
        },
      }),
      db.query.coreProductIdentity.findMany({
        orderBy: [asc(coreProductIdentity.name)],
        columns: {
          id: true,
          name: true,
          slug: true,
          sku: true,
          categoryId: true,
          subCategoryId: true,
        },
      }),
    ]);

    return {
      types,
      categories,
      subCategories,
      brands,
      variantOptions,
      coreProducts,
    };
  }),

  getStats: adminProcedure.handler(async () => {
    const rows = await db
      .select({
        status: catalogApprovalRequest.status,
        count: count(),
      })
      .from(catalogApprovalRequest)
      .groupBy(catalogApprovalRequest.status);

    const stats = { total: 0, pending: 0, approved: 0, rejected: 0 };
    for (const row of rows) {
      stats[row.status] = row.count;
      stats.total += row.count;
    }
    return stats;
  }),

  listRequests: adminProcedure
    .input(requestListInput.optional())
    .handler(async ({ input }) => {
      const filters: z.infer<typeof requestListInput> = {
        limit: 50,
        ...(input ?? {}),
      };
      const conditions: SQL[] = [];

      if (filters.requestType) {
        conditions.push(
          eq(catalogApprovalRequest.requestType, filters.requestType),
        );
      }
      if (filters.status && filters.status !== "all") {
        conditions.push(eq(catalogApprovalRequest.status, filters.status));
      }
      const dateStart = getDateRangeStart(filters.dateRange);
      if (dateStart) {
        conditions.push(gte(catalogApprovalRequest.createdAt, dateStart));
      }
      if (filters.search?.trim()) {
        const term = `%${filters.search.trim()}%`;
        const searchCondition = or(
          sql`${catalogApprovalRequest.payload}::text ILIKE ${term}`,
          sql`EXISTS (
            SELECT 1
            FROM ${user}
            WHERE ${user.id} = ${catalogApprovalRequest.requestedBy}
              AND (
                ${user.name} ILIKE ${term}
                OR ${user.email} ILIKE ${term}
                OR ${user.shopName} ILIKE ${term}
                OR ${user.warehouseName} ILIKE ${term}
                OR ${user.phoneNumber} ILIKE ${term}
              )
          )`,
        );
        if (searchCondition) conditions.push(searchCondition);
      }

      const requests = await db.query.catalogApprovalRequest.findMany({
        where: conditions.length > 0 ? and(...conditions) : undefined,
        with: {
          requester: {
            columns: {
              id: true,
              name: true,
              email: true,
              role: true,
              shopName: true,
              warehouseName: true,
              phoneNumber: true,
            },
          },
          reviewer: {
            columns: { id: true, name: true, email: true },
          },
        },
        orderBy: [desc(catalogApprovalRequest.createdAt)],
        limit: filters.limit ?? 50,
      });

      const storeProducts = await storeProductsFor(
        requests
          .map((request) => Number(request.payload?.coreProductId))
          .filter((id) => Number.isInteger(id) && id > 0),
      );
      return {
        requests: requests.map((request) => ({
          ...request,
          storeProduct:
            storeProducts.get(Number(request.payload?.coreProductId)) ?? null,
        })),
      };
    }),

  approveRequest: adminProcedure
    .input(approveRequestInput)
    .handler(async ({ context, input }) => {
      return approveCatalogRequest(input, context.session.user.id);
    }),

  rejectRequest: adminProcedure
    .input(
      z.object({
        id: z.number().int(),
        adminNote: z.string().min(1).max(1000),
      }),
    )
    .handler(async ({ context, input }) => {
      const existing = await db.query.catalogApprovalRequest.findFirst({
        where: eq(catalogApprovalRequest.id, input.id),
        columns: { id: true, status: true },
      });
      if (!existing) {
        throw new ORPCError("NOT_FOUND", { message: "Request not found" });
      }
      if (existing.status !== "pending") {
        throw new ORPCError("BAD_REQUEST", {
          message: "Only pending requests can be rejected",
        });
      }

      const [updated] = await db
        .update(catalogApprovalRequest)
        .set({
          status: "rejected",
          adminNote: input.adminNote,
          reviewedBy: context.session.user.id,
          reviewedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(catalogApprovalRequest.id, input.id))
        .returning();

      return { request: updated!, message: "Request rejected" };
    }),
};
