"use client";

import type { FulfillmentMode } from "@bikalpo-project/db/fulfillment";
import { Minus, Package, Plus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import styles from "@/components/features/products/catalog-product-card.module.css";
import {
  type CylinderSaleMode,
  CylinderTypeRadios,
  shortVariantLabel,
} from "@/components/features/products/cylinder-type-radios";
import {
  OfferPrice,
  OfferTag,
  type StoreOffer,
} from "@/components/storefront/store-offer";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { warehouseCartLineKey } from "@/lib/warehouse-storefront-cart";

export type WarehouseCylinderSaleMode = CylinderSaleMode;
export { CylinderTypeRadios, shortVariantLabel, warehouseCartLineKey };

export interface WarehouseProductVariantOption {
  inventoryId: number;
  variantId: number;
  sku?: string | null;
  label: string;
  pricePerUnit: string;
  unit: string;
  availableQty: number;
  moq: number;
  weightKg?: number;
  innerPackSizeKg?: number;
  packCountInside?: number;
  packType?: string;
  fulfillmentMode?: FulfillmentMode;
  targetVariantId?: number | null;
  canExchange?: boolean;
  /** Taken off the price when a retailer buys it as Exchange. */
  exchangeCreditAmount?: number;
  /** The variant's best offer (client 2026-12-20, item 16). */
  offer?: StoreOffer | null;
}

export interface WarehouseProduct {
  id: number;
  name: string;
  slug?: string | null;
  categorySlug?: string | null;
  brand: string;
  sku?: string | null;
  image: string;
  pricePerUnit: string;
  unit: string;
  moq: number;
  moqUnit: string;
  availableQty: number;
  availableUnit: string;
  rating: number;
  reviewCount: number;
  stockStatus: "high" | "medium" | "low";
  variants: WarehouseProductVariantOption[];
  selectedVariant?: WarehouseProductVariantOption;
  canExchange?: boolean;
  cylinderSaleMode?: WarehouseCylinderSaleMode;
}

interface WarehouseProductCardProps {
  product: WarehouseProduct;
  detailHref?: string;
  onBuyNow?: (product: WarehouseProduct) => void;
  /** `preview`: the warehouse owner's own My Store; ordering is disabled. */
  mode?: "default" | "retailer" | "w2w" | "view-only" | "preview";
  cart?: any[];
  onAddToCart?: (product: WarehouseProduct) => void;
  onUpdateQuantity?: (
    variantId: number,
    delta: number,
    cylinderSaleMode?: WarehouseCylinderSaleMode,
  ) => void;
}

function getStockDot(status: "high" | "medium" | "low") {
  switch (status) {
    case "high":
      return "bg-emerald-500";
    case "medium":
      return "bg-amber-500";
    case "low":
      return "bg-red-500";
  }
}

export function WarehouseProductCard({
  product,
  detailHref,
  onBuyNow,
  mode = "default",
  cart = [],
  onAddToCart,
  onUpdateQuantity,
}: WarehouseProductCardProps) {
  const [imageError, setImageError] = useState(false);
  const [selectedVariantId, setSelectedVariantId] = useState(
    product.selectedVariant?.variantId ?? product.variants[0]?.variantId,
  );
  const [cylinderSaleMode, setCylinderSaleMode] =
    useState<WarehouseCylinderSaleMode>("exchange");
  const [variantChosen, setVariantChosen] = useState(false);
  const [saleModeChosen, setSaleModeChosen] = useState(false);
  const selectedVariant =
    product.variants.find(
      (variant) => variant.variantId === selectedVariantId,
    ) ??
    product.selectedVariant ??
    product.variants[0];
  const displayProduct = selectedVariant
    ? {
        ...product,
        id: selectedVariant.inventoryId,
        sku: selectedVariant.sku,
        pricePerUnit: selectedVariant.pricePerUnit,
        unit: selectedVariant.unit,
        moq: selectedVariant.moq,
        moqUnit: selectedVariant.unit,
        availableQty: selectedVariant.availableQty,
        availableUnit: `${selectedVariant.unit} Available`,
        selectedVariant,
      }
    : product;
  const listingCanExchange = Boolean(
    selectedVariant?.canExchange ?? product.canExchange,
  );
  const previewCylinderSaleMode: WarehouseCylinderSaleMode = listingCanExchange
    ? cylinderSaleMode
    : "new";
  const effectiveCylinderSaleMode: WarehouseCylinderSaleMode =
    mode === "retailer" ? previewCylinderSaleMode : "new";
  const variantId =
    displayProduct.selectedVariant?.variantId || displayProduct.id;
  const inCart = cart?.find(
    (item) =>
      warehouseCartLineKey(item.variantId, item.cylinderSaleMode) ===
      warehouseCartLineKey(variantId, effectiveCylinderSaleMode),
  );
  // A retailer buying Exchange sees the price less the exchange credit, the
  // price the order charges (2026-12-17 meeting).
  const shownPrice = Math.max(
    0,
    Number(displayProduct.pricePerUnit) -
      (effectiveCylinderSaleMode === "exchange"
        ? (selectedVariant?.exchangeCreditAmount ?? 0)
        : 0),
  );
  const productForCart: WarehouseProduct = {
    ...displayProduct,
    canExchange: listingCanExchange,
    cylinderSaleMode: effectiveCylinderSaleMode,
  };

  const isCylinder =
    product.variants.some(
      (variant) => variant.packType === "cylinder" || variant.canExchange,
    ) ||
    product.categorySlug === "lpg" ||
    product.categorySlug === "industrial-lpg";
  const packContents = selectedVariant
    ? describePackContents(selectedVariant, product.name, isCylinder)
    : null;
  const ordering = mode === "w2w" || mode === "retailer";
  const addDisabled =
    mode === "view-only" ||
    mode === "preview" ||
    !selectedVariant ||
    displayProduct.availableQty <= 0 ||
    (ordering ? !onAddToCart : !onBuyNow);
  const variantLabel = isCylinder ? "Size" : "Pack";
  const variantSelect = (
    <Select
      value={variantChosen ? String(selectedVariant?.variantId ?? "") : ""}
      onValueChange={(value) => {
        setVariantChosen(true);
        const nextId = Number(value);
        const next = product.variants.find((v) => v.variantId === nextId);
        setSelectedVariantId(nextId);
        setCylinderSaleMode(next?.canExchange ? "exchange" : "new");
      }}
      disabled={product.variants.length === 0}
    >
      <SelectTrigger
        className={styles.select}
        aria-label={`${variantLabel} for ${product.name}`}
      >
        <SelectValue placeholder={variantLabel} />
      </SelectTrigger>
      <SelectContent>
        {product.variants.map((variant) => (
          <SelectItem key={variant.variantId} value={String(variant.variantId)}>
            {shortVariantLabel(variant.label, product.name)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
  const imageNode =
    !imageError && product.image ? (
      <Image
        src={product.image}
        alt={product.name}
        fill
        sizes="(max-width: 800px) 50vw, 25vw"
        className="object-cover"
        onError={() => setImageError(true)}
        unoptimized={product.image.startsWith("http")}
      />
    ) : (
      <span className={styles.emptyImage}>
        <Package className="size-10" aria-hidden="true" />
        <span className="sr-only">No product image available</span>
      </span>
    );
  const nameNode = (
    <h3 className={styles.name} title={product.name}>
      <span className={styles.nameText}>{product.name}</span>
    </h3>
  );

  // Client review 2026-11-28: the wholesaler card follows the retailer's
  // compact card. A plus on the image, brand on the right, pack contents in
  // place of MOQ, and two selects underneath.
  return (
    <Card className={`gap-0 py-0 ring-0 ${styles.card}`}>
      <div className={styles.image}>
        {detailHref ? (
          <Link
            href={detailHref}
            className={styles.imageLink}
            aria-label={product.name}
          >
            {imageNode}
          </Link>
        ) : (
          <div className={styles.imageLink}>{imageNode}</div>
        )}

        <span className="absolute top-2 left-2 inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white/90 px-2 py-0.5 text-[10px] font-medium text-zinc-700 shadow-sm backdrop-blur-sm">
          <span
            className={`size-1.5 rounded-full ${getStockDot(product.stockStatus)}`}
          />
          {displayProduct.availableQty} in stock
        </span>
        <OfferTag offer={selectedVariant?.offer} />

        {ordering && inCart ? (
          <div
            className={styles.quantity}
            role="group"
            aria-label={`Quantity for ${product.name}`}
          >
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className={styles.quantityButton}
              onClick={(e) => {
                e.stopPropagation();
                onUpdateQuantity?.(variantId, -1, effectiveCylinderSaleMode);
              }}
              aria-label={`Decrease ${product.name} quantity`}
            >
              <Minus aria-hidden="true" />
            </Button>
            <span aria-live="polite">{inCart.quantity}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className={styles.quantityButton}
              onClick={(e) => {
                e.stopPropagation();
                onUpdateQuantity?.(variantId, 1, effectiveCylinderSaleMode);
              }}
              aria-label={`Increase ${product.name} quantity`}
            >
              <Plus aria-hidden="true" />
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={styles.add}
            disabled={addDisabled}
            title={
              mode === "preview"
                ? "Ordering is disabled in preview"
                : mode === "view-only"
                  ? "This is your own store"
                  : undefined
            }
            onClick={(e) => {
              e.stopPropagation();
              if (ordering) onAddToCart?.(productForCart);
              else onBuyNow?.(displayProduct);
            }}
            aria-label={`Add ${product.name} to cart`}
          >
            <Plus aria-hidden="true" />
          </Button>
        )}
      </div>

      <div className={styles.body}>
        {product.brand ? (
          <span className="mb-0.5 block truncate text-right text-[11px] font-medium text-zinc-500">
            {product.brand}
          </span>
        ) : null}
        {detailHref ? (
          <Link href={detailHref} className={styles.nameLink}>
            {nameNode}
          </Link>
        ) : (
          nameNode
        )}
        <div className={`${styles.priceLine} flex-nowrap justify-between`}>
          <span className="flex min-w-0 items-baseline gap-1.5">
            <OfferPrice
              price={shownPrice}
              offer={selectedVariant?.offer}
              priceClassName={styles.price}
            />
            <span className={`${styles.unit} truncate`}>
              / {shortVariantLabel(displayProduct.unit, product.name)}
            </span>
          </span>
          {packContents ? (
            <span className="shrink-0 whitespace-nowrap text-right text-[11px] font-medium text-zinc-600">
              {packContents}
            </span>
          ) : null}
        </div>
        <div className={styles.selects}>
          {isCylinder ? (
            variantSelect
          ) : (
            <Select disabled={!product.brand}>
              <SelectTrigger
                className={styles.select}
                aria-label={`Brand for ${product.name}`}
              >
                <SelectValue placeholder="Brand" />
              </SelectTrigger>
              <SelectContent>
                {product.brand ? (
                  <SelectItem value={product.brand}>{product.brand}</SelectItem>
                ) : null}
              </SelectContent>
            </Select>
          )}
          {isCylinder ? (
            <Select
              value={saleModeChosen ? previewCylinderSaleMode : ""}
              onValueChange={(value) => {
                setSaleModeChosen(true);
                setCylinderSaleMode(value as WarehouseCylinderSaleMode);
              }}
              disabled={!selectedVariant}
            >
              <SelectTrigger
                className={styles.select}
                aria-label={`Type for ${product.name}`}
              >
                <SelectValue placeholder="Type" />
              </SelectTrigger>
              <SelectContent>
                {listingCanExchange ? (
                  <SelectItem value="exchange">Exchange</SelectItem>
                ) : null}
                <SelectItem value="new">New</SelectItem>
              </SelectContent>
            </Select>
          ) : (
            variantSelect
          )}
        </div>
      </div>
    </Card>
  );
}

/**
 * What one selling unit holds, shown where MOQ used to be: "50 Liter (10 × 5
 * Liter)" for a carton with inner packs, just "1 Cylinder" for a cylinder.
 */
function describePackContents(
  variant: WarehouseProductVariantOption,
  productName: string,
  isCylinder: boolean,
): string | null {
  if (isCylinder) return "1 Cylinder";
  const count = Number(variant.packCountInside) || 0;
  // A single pack is already named by the unit after the price.
  if (count <= 0) return null;
  const main = shortVariantLabel(variant.label, productName);
  const innerSize = Number(variant.innerPackSizeKg) || 0;
  const measure =
    /(\d+(?:\.\d+)?)\s*(kg|gm|g|ml|liter|litre|ltr|l)\b/i.exec(main)?.[2] ??
    "kg";
  const inner =
    innerSize > 0
      ? `${count} × ${innerSize.toLocaleString("en-BD")} ${measure}`
      : `${count} packs`;
  return `${main} (${inner})`;
}

export function WarehouseProductCardSkeleton() {
  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white">
      <Skeleton className="h-[145px] w-full rounded-none md:h-[185px]" />
      <div className="flex flex-col p-3">
        <Skeleton className="mb-1.5 ml-auto h-3 w-14" />
        <Skeleton className="mb-2 h-4 w-5/6" />
        <div className="flex items-end justify-between">
          <Skeleton className="h-5 w-20" />
          <Skeleton className="h-3 w-14" />
        </div>
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <Skeleton className="h-7 rounded-lg" />
          <Skeleton className="h-7 rounded-lg" />
        </div>
      </div>
    </div>
  );
}
