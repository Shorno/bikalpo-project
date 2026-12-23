"use client";

import { useQuery } from "@tanstack/react-query";
import { Check, Package } from "lucide-react";
import type { Dispatch, ReactNode, SetStateAction } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";

/**
 * Offers built from Admin templates, shared by the retailer's Promotions page
 * and the wholesaler's (user, 2026-12-16). The list's View opens the offer in
 * the create form as a read-only modal; creating and editing are full pages.
 */

export type OfferPortal = "shop" | "warehouse";

export const OFFER_PORTALS = {
  shop: {
    api: orpc.retailerOffer,
    basePath: "/dashboard/promotions",
    listSubtitle: "Store and warehouse offers",
  },
  warehouse: {
    api: orpc.warehouseOffer,
    basePath: "/warehouse/dashboard/promotions",
    listSubtitle: "Wholesale store offers",
  },
} as const;

export function offerApi(portal: OfferPortal) {
  return OFFER_PORTALS[portal].api;
}

export const OFFER_STATUS_LABEL = {
  active: "Active",
  scheduled: "Scheduled",
  // Every use is taken; a higher limit runs the offer again.
  limit_reached: "Limit reached",
  expired: "Expired",
  draft: "Draft",
} as const;
export type OfferStatus = keyof typeof OFFER_STATUS_LABEL;
/** The status filter's choices; FilterSelect adds "All" itself. */
export const OFFER_STATUS_OPTIONS = (
  Object.keys(OFFER_STATUS_LABEL) as OfferStatus[]
).map((id) => ({ id, name: OFFER_STATUS_LABEL[id] }));
export type OfferType = "percentage" | "flat" | "buy_x_get_y";
type ApplyTo = "product" | "category" | "all_products";
type TargetType = "all_customers" | "specific_customers" | "area";
type Activation = "activate" | "draft";

export type OfferCustomer = {
  key: string;
  linkedUserId: string | null;
  name: string;
  phone: string | null;
};

export type CreationOptions = Awaited<
  ReturnType<typeof orpc.retailerOffer.getCreationOptions.call>
>;
export type OfferDetail = Awaited<
  ReturnType<typeof orpc.retailerOffer.getDetail.call>
>;
type OfferTemplate = CreationOptions["templates"][number];
type TemplateProduct = OfferTemplate["buyProducts"][number];

export type OfferForm = {
  templateId: number | null;
  name: string;
  applyTo: ApplyTo;
  productId: number | null;
  variantId: number | null;
  categoryId: number | null;
  discountValue: string;
  minimumQuantity: string;
  /** Cart total the offer needs (item 17); blank = none. */
  minimumOrderAmount: string;
  maximumLimit: string;
  startDate: string;
  endDate: string;
  allDay: boolean;
  startTime: string;
  endTime: string;
  targetType: TargetType;
  targetCustomerKeys: string[];
  targetAreaIds: number[];
  activation: Activation;
};

function isoDate(date: Date) {
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 10);
}

function dateInput(value: Date | string) {
  return isoDate(new Date(value));
}

export function initialOfferForm(): OfferForm {
  const start = new Date();
  const end = new Date();
  end.setDate(end.getDate() + 7);
  return {
    templateId: null,
    name: "",
    applyTo: "product",
    productId: null,
    variantId: null,
    categoryId: null,
    discountValue: "",
    minimumQuantity: "1",
    minimumOrderAmount: "",
    maximumLimit: "",
    startDate: isoDate(start),
    endDate: isoDate(end),
    allDay: true,
    startTime: "09:00",
    endTime: "21:00",
    targetType: "all_customers",
    targetCustomerKeys: [],
    targetAreaIds: [],
    activation: "activate",
  };
}

export function offerFormFromDetail(detail: OfferDetail): OfferForm {
  return {
    templateId: detail.templateId,
    name: detail.name,
    applyTo:
      detail.offerType === "buy_x_get_y"
        ? "all_products"
        : (detail.applyTo as ApplyTo),
    productId: detail.productId,
    variantId: detail.variantId,
    categoryId: detail.categoryId,
    discountValue: detail.discountValue ?? "",
    minimumQuantity: detail.minimumQuantity,
    minimumOrderAmount:
      Number(detail.minimumOrderAmount ?? 0) > 0
        ? String(Number(detail.minimumOrderAmount))
        : "",
    maximumLimit: detail.maximumLimit ? String(detail.maximumLimit) : "",
    startDate: dateInput(detail.startDate),
    endDate: dateInput(detail.endDate),
    allDay: detail.allDay,
    startTime: detail.startTime ?? "09:00",
    endTime: detail.endTime ?? "21:00",
    targetType: detail.targetType as TargetType,
    targetCustomerKeys: detail.targetCustomerKeys,
    targetAreaIds: detail.targetAreaIds,
    activation: detail.status === "draft" ? "draft" : "activate",
  };
}

export function offerPayload(form: OfferForm) {
  return {
    name: form.name,
    applyTo: form.applyTo,
    // An offer is on a product and covers all its variants (client 2026-12-20).
    productId: form.applyTo === "product" ? form.productId : null,
    variantId: null,
    categoryId: form.applyTo === "category" ? form.categoryId : null,
    discountValue: form.discountValue ? Number(form.discountValue) : null,
    minimumQuantity: Number(form.minimumQuantity),
    minimumOrderAmount: Number(form.minimumOrderAmount) || 0,
    maximumLimit: form.maximumLimit ? Number(form.maximumLimit) : null,
    startDate: new Date(`${form.startDate}T00:00:00`).toISOString(),
    endDate: new Date(`${form.endDate}T23:59:59`).toISOString(),
    allDay: form.allDay,
    startTime: form.allDay ? null : form.startTime,
    endTime: form.allDay ? null : form.endTime,
    targetType: form.targetType,
    targetCustomerKeys: form.targetCustomerKeys,
    targetAreaIds: form.targetAreaIds,
  };
}

/**
 * The customers an offer can target: the retailer's customer book, or the
 * wholesaler's customers (retailers and wholesalers).
 */
export function useOfferCustomers(portal: OfferPortal, enabled: boolean) {
  const shop = useQuery({
    ...orpc.retailerPos.searchCustomers.queryOptions({ input: {} }),
    enabled: enabled && portal === "shop",
  });
  const warehouse = useQuery({
    queryKey: ["offer-customers", "warehouse"],
    queryFn: () => orpc.customerPage.list.call({}),
    enabled: enabled && portal === "warehouse",
  });
  if (portal === "shop") return (shop.data?.customers ?? []) as OfferCustomer[];
  return (warehouse.data?.customers ?? []).map(
    (customer): OfferCustomer => ({
      key: customer.key,
      linkedUserId: null,
      name: customer.name,
      phone: customer.phone,
    }),
  );
}

export function offerMoney(value: number | string | null | undefined) {
  return new Intl.NumberFormat("en-BD", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number(value ?? 0));
}

export function offerShortDate(value: Date | string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
  }).format(new Date(value));
}

/** A template as the form shows it; a saved offer falls back to its snapshot. */
function templateFromDetail(detail: OfferDetail): OfferTemplate {
  const snapshot = detail.templateSnapshot;
  const asProducts = (products: typeof snapshot.buyProducts) =>
    products.map((product) => ({
      ...product,
      catalogVariantId: product.catalogVariantId ?? null,
      ownerVariantId: null,
      available: true,
    })) as TemplateProduct[];
  return {
    id: detail.templateId,
    name: snapshot.name,
    type: detail.offerType as OfferType,
    typeLabel: detail.typeLabel,
    orderTotal: detail.orderTotal,
    description: snapshot.description ?? "",
    benefitType: snapshot.benefitType,
    benefitValue: snapshot.benefitValue,
    comboRule: snapshot.comboRule,
    buyProducts: asProducts(snapshot.buyProducts),
    getProducts: asProducts(snapshot.getProducts),
    minimumQuantity: Number(detail.minimumQuantity) || 1,
    minimumOrderAmount: Number(detail.minimumOrderAmount ?? 0),
    applyOn: detail.applyTo === "all_products" ? "full_store" : "product",
    maximumLimit: detail.maximumLimit,
    startDate: null,
    endDate: null,
    expectedOrders: 0,
  } as OfferTemplate;
}

/** Step 1 to 7 of the offer form; `detail` turns it into a read-only view. */
export function OfferFormSteps({
  form,
  setForm,
  options,
  customers,
  editing = false,
  detail,
}: {
  form: OfferForm;
  setForm: Dispatch<SetStateAction<OfferForm>>;
  options: CreationOptions | undefined;
  customers: OfferCustomer[];
  editing?: boolean;
  detail?: OfferDetail;
}) {
  const readOnly = detail !== undefined;
  const liveTemplate = options?.templates.find(
    (item) => item.id === form.templateId,
  );
  // A saved Buy X Get Y offer shows the products it was saved with.
  const template =
    detail && (!liveTemplate || detail.offerType === "buy_x_get_y")
      ? {
          ...templateFromDetail(detail),
          ...(liveTemplate && { expectedOrders: liveTemplate.expectedOrders }),
        }
      : liveTemplate;
  // Older offers were saved on one variant; they still open on its product.
  const variant = options?.variants.find((item) => item.id === form.variantId);
  const selectedProductId = form.productId ?? variant?.productId ?? null;
  const products = [
    ...new Map(
      options?.variants.map((item) => [
        item.productId,
        {
          id: item.productId,
          // No brand in front when the name already starts with it.
          name:
            item.brandName &&
            !item.productName
              .toLowerCase()
              .startsWith(item.brandName.toLowerCase())
              ? `${item.brandName} ${item.productName}`
              : item.productName,
        },
      ]) ?? [],
    ).values(),
  ].sort((left, right) => left.name.localeCompare(right.name));
  const productVariants =
    options?.variants.filter((item) => item.productId === selectedProductId) ??
    [];
  const selectedProduct = products.find(
    (item) => item.id === selectedProductId,
  );
  // The offer covers every variant, so the estimate uses their average price.
  const averagePrice = productVariants.length
    ? productVariants.reduce((sum, item) => sum + item.price, 0) /
      productVariants.length
    : 0;
  const category = options?.categories.find(
    (item) => item.id === form.categoryId,
  );
  const isBuyXGetY = template?.type === "buy_x_get_y";
  // An Order Total template (item 17): whole store, minimum order required.
  const isOrderTotal = Boolean(template?.orderTotal);
  const unavailableTemplateProducts =
    isBuyXGetY && !readOnly
      ? [...template.buyProducts, ...template.getProducts].filter(
          (item) => !item.available,
        )
      : [];
  const comboSummary = isBuyXGetY
    ? `${template.buyProducts
        .map(
          (item) =>
            `${item.brandName ? `${item.brandName} ` : ""}${item.variantName || item.name} ×${item.quantity}`,
        )
        .join(" + ")} → ${template.getProducts
        .map(
          (item) =>
            `${item.brandName ? `${item.brandName} ` : ""}${item.variantName || item.name} ×${item.quantity}`,
        )
        .join(" + ")}`
    : "";
  const productLabel = isBuyXGetY
    ? comboSummary
    : form.applyTo === "all_products"
      ? "All Products"
      : form.applyTo === "category"
        ? (category?.name ?? detail?.categoryName ?? "Select category")
        : (selectedProduct?.name ?? detail?.product ?? "Select product");
  const discountLabel =
    template?.type === "percentage"
      ? `${form.discountValue || 0}% OFF`
      : template?.type === "flat"
        ? `৳ ${form.discountValue || 0} OFF`
        : `Buy ${form.minimumQuantity || 0} Get ${template?.getProducts.reduce((sum, item) => sum + item.quantity, 0) || 1}`;
  const averageDiscount =
    template?.type === "percentage"
      ? (averagePrice * Number(form.discountValue || 0)) / 100
      : template?.type === "flat"
        ? Number(form.discountValue || 0)
        : averagePrice;

  const selectTemplate = (id: number) => {
    const selected = options?.templates.find((item) => item.id === id);
    if (!selected) return;
    setForm((current) => ({
      ...current,
      templateId: id,
      name: current.name || selected.name,
      // A whole-store template (Total Amount Offer) covers all products.
      applyTo:
        selected.type === "buy_x_get_y" || selected.applyOn === "full_store"
          ? "all_products"
          : current.applyTo,
      productId: selected.type === "buy_x_get_y" ? null : current.productId,
      variantId: selected.type === "buy_x_get_y" ? null : current.variantId,
      categoryId: selected.type === "buy_x_get_y" ? null : current.categoryId,
      discountValue:
        selected.benefitType === "free_product"
          ? ""
          : String(selected.benefitValue ?? ""),
      minimumQuantity: String(selected.minimumQuantity || 1),
      minimumOrderAmount:
        selected.minimumOrderAmount > 0
          ? String(selected.minimumOrderAmount)
          : "",
      maximumLimit: selected.maximumLimit ? String(selected.maximumLimit) : "",
      startDate: selected.startDate
        ? dateInput(selected.startDate)
        : current.startDate,
      endDate: selected.endDate ? dateInput(selected.endDate) : current.endDate,
    }));
  };

  // The read-only view lists only the chosen template, customers and areas.
  const templateRows = readOnly
    ? template
      ? [template]
      : []
    : (options?.templates ?? []);
  const shownCustomers = readOnly
    ? customers.filter((customer) =>
        customerTargetKeys(customer).some((key) =>
          form.targetCustomerKeys.includes(key),
        ),
      )
    : customers;
  const shownAreas = readOnly
    ? (options?.areas ?? []).filter((area) =>
        form.targetAreaIds.includes(area.id),
      )
    : (options?.areas ?? []);
  const productOptions =
    readOnly &&
    selectedProductId &&
    !products.some((item) => item.id === selectedProductId)
      ? [
          ...products,
          { id: selectedProductId, name: detail?.productName ?? "" },
        ]
      : products;
  const categoryOptions =
    readOnly &&
    form.categoryId &&
    !options?.categories.some((item) => item.id === form.categoryId)
      ? [
          ...(options?.categories ?? []),
          { id: form.categoryId, name: detail?.categoryName ?? "" },
        ]
      : (options?.categories ?? []);
  const update = (patch: Partial<OfferForm>) =>
    setForm((current) => ({ ...current, ...patch }));

  return (
    <div className="divide-y">
      <FormStep number="01" title="Select Offer Template">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-y text-sm">
            <thead className="border-b bg-muted/30 text-left text-xs text-muted-foreground">
              <tr>
                {["Template Name", "Type", "Description", "Action"].map(
                  (label) => (
                    <th
                      key={label}
                      className={cn(
                        "px-3 py-2.5 font-medium",
                        label === "Action" && "text-right",
                      )}
                    >
                      {label}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody className="divide-y">
              {templateRows.map((item) => (
                <tr
                  key={item.id}
                  className={cn(
                    "transition-colors hover:bg-muted/20",
                    item.id === form.templateId && "bg-primary/5",
                  )}
                >
                  <td className="px-3 py-3 font-medium">{item.name}</td>
                  <td className="px-3 py-3">{item.typeLabel}</td>
                  <td className="max-w-md px-3 py-3 text-muted-foreground">
                    {item.description}
                  </td>
                  <td className="px-3 py-3 text-right">
                    <Button
                      type="button"
                      size="sm"
                      variant={
                        item.id === form.templateId ? "default" : "outline"
                      }
                      onClick={() => selectTemplate(item.id)}
                      disabled={editing || readOnly}
                    >
                      {item.id === form.templateId ? (
                        <>
                          <Check className="mr-1 h-3.5 w-3.5" /> Selected
                        </>
                      ) : (
                        "Select"
                      )}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 text-sm text-muted-foreground">
          Selected:{" "}
          <strong className="text-foreground">{template?.name ?? "—"}</strong>
        </div>
      </FormStep>

      <FormStep
        number="02"
        title={isBuyXGetY ? "Buy & Get Products" : "Select Product / Category"}
      >
        {isBuyXGetY ? (
          <div className="space-y-6">
            <TemplateProductTable
              title="Buy products"
              products={template.buyProducts}
              showAvailability={!readOnly}
            />
            <TemplateProductTable
              title="Get products"
              products={template.getProducts}
              showAvailability={!readOnly}
            />
            {unavailableTemplateProducts.length > 0 ? (
              <p className="text-sm text-destructive">
                {unavailableTemplateProducts.length} required variant
                {unavailableTemplateProducts.length === 1 ? " is" : "s are"} not
                carried by this store. You can save a draft, but the offer
                cannot be activated.
              </p>
            ) : null}
          </div>
        ) : (
          <>
            <FieldLabel>Apply Offer To</FieldLabel>
            <ChoiceRow
              options={[
                { value: "product", label: "Specific Product" },
                { value: "category", label: "Category" },
                { value: "all_products", label: "All Products" },
              ]}
              value={isOrderTotal ? "all_products" : form.applyTo}
              disabled={readOnly || isOrderTotal}
              onChange={(applyTo) => update({ applyTo: applyTo as ApplyTo })}
            />
            {isOrderTotal ? (
              <p className="mt-2 text-xs text-muted-foreground">
                An Order Total offer covers the whole store.
              </p>
            ) : null}
            {form.applyTo === "product" && (
              <div className="mt-5">
                <FieldLabel>Select Product</FieldLabel>
                <select
                  aria-label="Select product"
                  value={selectedProductId ?? ""}
                  disabled={readOnly}
                  onChange={(event) =>
                    update({
                      productId: event.target.value
                        ? Number(event.target.value)
                        : null,
                      variantId: null,
                    })
                  }
                  className={SELECT_CLASS}
                >
                  <option value="">Select product</option>
                  {productOptions.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {form.applyTo === "category" && (
              <div className="mt-5">
                <FieldLabel>Category</FieldLabel>
                <select
                  aria-label="Select category"
                  value={form.categoryId ?? ""}
                  disabled={readOnly}
                  onChange={(event) =>
                    update({
                      categoryId: event.target.value
                        ? Number(event.target.value)
                        : null,
                    })
                  }
                  className={SELECT_CLASS}
                >
                  <option value="">Select category</option>
                  {categoryOptions.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </>
        )}
      </FormStep>

      <FormStep number="03" title="Configure Offer Details">
        <div className="space-y-4">
          <FormInput
            label="Offer Name"
            value={form.name}
            disabled={readOnly}
            onChange={(name) => update({ name })}
          />
          <FormInput
            label="Discount Type"
            value={template?.typeLabel ?? ""}
            disabled
          />
          <FormInput
            label="Discount Value"
            type="number"
            value={form.discountValue}
            placeholder={
              template?.benefitType === "free_product" ? "Free" : "0"
            }
            disabled={readOnly || template?.benefitType === "free_product"}
            onChange={(discountValue) => update({ discountValue })}
          />
          <FormInput
            label={isBuyXGetY ? "Buy Quantity (Template)" : "Minimum Quantity"}
            type="number"
            value={form.minimumQuantity}
            disabled={readOnly || isBuyXGetY}
            onChange={(minimumQuantity) => update({ minimumQuantity })}
          />
          <FormInput
            label={
              isOrderTotal
                ? "Minimum Order Amount (৳)"
                : "Minimum Order Amount (৳, Optional)"
            }
            type="number"
            value={form.minimumOrderAmount}
            placeholder={isOrderTotal ? "10000" : "No minimum"}
            disabled={readOnly}
            onChange={(minimumOrderAmount) => update({ minimumOrderAmount })}
          />
          <FormInput
            label="Maximum Limit (Optional)"
            type="number"
            value={form.maximumLimit}
            disabled={readOnly}
            onChange={(maximumLimit) => update({ maximumLimit })}
          />
        </div>
      </FormStep>

      <FormStep number="04" title="Set Validity">
        <div className="space-y-4">
          <FormInput
            label="Start Date"
            type="date"
            value={form.startDate}
            disabled={readOnly}
            onChange={(startDate) => update({ startDate })}
          />
          <FormInput
            label="End Date"
            type="date"
            value={form.endDate}
            disabled={readOnly}
            onChange={(endDate) => update({ endDate })}
          />
        </div>
        <div className="mt-5">
          <FieldLabel>Time (Optional)</FieldLabel>
          <ChoiceRow
            options={[
              { value: "all", label: "All Day" },
              { value: "custom", label: "Custom Time" },
            ]}
            value={form.allDay ? "all" : "custom"}
            disabled={readOnly}
            onChange={(value) => update({ allDay: value === "all" })}
          />
        </div>
        {!form.allDay && (
          <div className="mt-4 space-y-4">
            <FormInput
              label="Start Time"
              type="time"
              value={form.startTime}
              disabled={readOnly}
              onChange={(startTime) => update({ startTime })}
            />
            <FormInput
              label="End Time"
              type="time"
              value={form.endTime}
              disabled={readOnly}
              onChange={(endTime) => update({ endTime })}
            />
          </div>
        )}
      </FormStep>

      <FormStep number="05" title="Target Settings">
        <FieldLabel>Apply To</FieldLabel>
        <ChoiceRow
          options={[
            { value: "all_customers", label: "All Customers" },
            { value: "specific_customers", label: "Specific Customers" },
            { value: "area", label: "Area Based" },
          ]}
          value={form.targetType}
          disabled={readOnly}
          onChange={(targetType) =>
            update({ targetType: targetType as TargetType })
          }
        />
        {form.targetType === "specific_customers" && (
          <div className="mt-5">
            <FieldLabel>Specific Customers</FieldLabel>
            <div className="max-h-52 divide-y overflow-y-auto rounded-lg border">
              {shownCustomers.map((customer) => (
                <CheckRow
                  key={customer.key}
                  checked={customerTargetKeys(customer).some((key) =>
                    form.targetCustomerKeys.includes(key),
                  )}
                  label={customer.name}
                  detail={customer.phone ?? ""}
                  disabled={readOnly}
                  onChange={() =>
                    setForm((current) => ({
                      ...current,
                      targetCustomerKeys: toggleCustomerTargets(
                        current.targetCustomerKeys,
                        customer,
                      ),
                    }))
                  }
                />
              ))}
              {readOnly && shownCustomers.length === 0 ? (
                <p className="px-3 py-2.5 text-sm text-muted-foreground">
                  {form.targetCustomerKeys.length} customer
                  {form.targetCustomerKeys.length === 1 ? "" : "s"} selected
                </p>
              ) : null}
            </div>
          </div>
        )}
        {form.targetType === "area" && (
          <div className="mt-5">
            <FieldLabel>Area</FieldLabel>
            <div className="max-h-52 divide-y overflow-y-auto rounded-lg border">
              {shownAreas.map((area) => (
                <CheckRow
                  key={area.id}
                  checked={form.targetAreaIds.includes(area.id)}
                  label={area.name}
                  disabled={readOnly}
                  onChange={() =>
                    setForm((current) => ({
                      ...current,
                      targetAreaIds: toggleValue(
                        current.targetAreaIds,
                        area.id,
                      ),
                    }))
                  }
                />
              ))}
              {readOnly && shownAreas.length === 0 ? (
                <p className="px-3 py-2.5 text-sm text-muted-foreground">
                  {form.targetAreaIds.length} area
                  {form.targetAreaIds.length === 1 ? "" : "s"} selected
                </p>
              ) : null}
            </div>
          </div>
        )}
      </FormStep>

      <FormStep number="06" title="Preview (Auto Generated)">
        <div className="space-y-6">
          <div>
            <FieldLabel>Offer Summary</FieldLabel>
            <div className="space-y-2 text-sm">
              <SummaryLine label={productLabel} value={discountLabel} />
              <SummaryLine
                label="Minimum Purchase"
                value={`${form.minimumQuantity || 0} Pack`}
              />
              {Number(form.minimumOrderAmount) > 0 ? (
                <SummaryLine
                  label="Minimum Order"
                  value={`৳${Number(form.minimumOrderAmount).toLocaleString("en-IN")}`}
                />
              ) : null}
              <SummaryLine
                label="Valid"
                value={`${offerShortDate(new Date(`${form.startDate}T00:00:00`))} – ${offerShortDate(new Date(`${form.endDate}T00:00:00`))}`}
              />
            </div>
          </div>
          <div>
            <FieldLabel>Estimated Impact</FieldLabel>
            <div className="space-y-2 text-sm">
              <SummaryLine
                label="Avg Discount"
                value={`৳ ${offerMoney(averageDiscount)} / Pack`}
              />
              <SummaryLine
                label="Expected Orders"
                value={`${template?.expectedOrders ?? 0}+`}
              />
            </div>
          </div>
        </div>
      </FormStep>

      <FormStep number="07" title="Activate Offer">
        <FieldLabel>Status</FieldLabel>
        {readOnly ? (
          <OfferStatusBadge status={detail.status} />
        ) : (
          <ChoiceRow
            options={[
              { value: "activate", label: "Activate Now" },
              { value: "draft", label: "Save as Draft" },
            ]}
            value={form.activation}
            onChange={(activation) =>
              update({ activation: activation as Activation })
            }
          />
        )}
      </FormStep>
    </div>
  );
}

/** True when the form can't be saved as chosen (an unavailable combo product). */
export function offerBlockedFromActivating(
  form: OfferForm,
  options: CreationOptions | undefined,
) {
  const template = options?.templates.find(
    (item) => item.id === form.templateId,
  );
  if (form.activation !== "activate" || template?.type !== "buy_x_get_y") {
    return false;
  }
  return [...template.buyProducts, ...template.getProducts].some(
    (item) => !item.available,
  );
}

const SELECT_CLASS =
  "h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:bg-muted/40 disabled:opacity-60";

export function FieldLabel({ children }: { children: ReactNode }) {
  return (
    <label className="mb-1.5 block text-xs font-medium text-foreground">
      {children}
    </label>
  );
}

export function OfferStatusBadge({ status }: { status: OfferStatus }) {
  const styles: Record<OfferStatus, string> = {
    active: "border-blue-200 bg-blue-50 text-blue-700",
    scheduled: "border-sky-200 bg-sky-50 text-sky-700",
    limit_reached: "border-red-200 bg-red-50 text-red-700",
    expired: "border-zinc-200 bg-zinc-100 text-zinc-600",
    draft: "border-amber-200 bg-amber-50 text-amber-700",
  };
  return (
    <Badge variant="outline" className={styles[status]}>
      {OFFER_STATUS_LABEL[status]}
    </Badge>
  );
}

export function FormStep({
  number,
  title,
  children,
}: {
  number: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={`offer-step-${number}`} className="space-y-4 py-6">
      <div className="flex items-start gap-3">
        <span className="font-mono text-xs font-semibold text-primary">
          {number}
        </span>
        <h2 className="text-sm font-semibold">{title}</h2>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

function TemplateProductTable({
  title,
  products,
  showAvailability,
}: {
  title: string;
  products: TemplateProduct[];
  showAvailability: boolean;
}) {
  return (
    <div>
      <h3 className="mb-2 text-xs font-medium">{title}</h3>
      <div className="border-y">
        {products.map((product, index) => {
          const available = product.available === true;
          return (
            <div
              key={`${product.variantId ?? product.productId}-${index}`}
              className="grid gap-3 border-b px-1 py-3 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_5rem_7rem] sm:items-center"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                  <Package className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {[product.brandName, product.variantName || product.name]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {product.variantName ? `${product.name} · ` : ""}
                    {product.sku || product.category}
                  </p>
                </div>
              </div>
              <div className="font-mono text-sm tabular-nums sm:text-center">
                ×{product.quantity}
              </div>
              {showAvailability ? (
                <Badge
                  variant="outline"
                  className={cn(
                    "w-fit justify-self-start sm:justify-self-end",
                    available
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-red-200 bg-red-50 text-red-700",
                  )}
                >
                  {available ? "Available" : "Unavailable"}
                </Badge>
              ) : (
                <span />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ChoiceRow({
  options,
  value,
  onChange,
  disabled,
}: {
  options: Array<{ value: string; label: string }>;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup">
      {options.map((option) => (
        <button
          type="button"
          key={option.value}
          onClick={() => onChange(option.value)}
          aria-pressed={value === option.value}
          disabled={disabled}
          className={cn(
            "flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-semibold disabled:cursor-default",
            value === option.value
              ? "border-primary bg-primary/5 text-primary ring-1 ring-primary/20"
              : "border-border bg-background text-muted-foreground hover:border-foreground/25 hover:text-foreground disabled:opacity-50 disabled:hover:border-border disabled:hover:text-muted-foreground",
          )}
        >
          <span
            className={cn(
              "h-3.5 w-3.5 rounded-full border",
              value === option.value
                ? "border-[4px] border-primary"
                : "border-border",
            )}
          />
          {option.label}
        </button>
      ))}
    </div>
  );
}

function FormInput({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  disabled,
}: {
  label: string;
  value: string;
  onChange?: (value: string) => void;
  type?: string;
  placeholder?: string;
  disabled?: boolean;
}) {
  return (
    <div>
      <FieldLabel>{label}</FieldLabel>
      <Input
        type={type}
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(event) => onChange?.(event.target.value)}
      />
    </div>
  );
}

function CheckRow({
  checked,
  label,
  detail,
  onChange,
  disabled,
}: {
  checked: boolean;
  label: string;
  detail?: string;
  onChange: () => void;
  disabled?: boolean;
}) {
  return (
    <label
      className={cn(
        "flex items-center gap-3 px-3 py-2.5",
        disabled ? "cursor-default" : "cursor-pointer hover:bg-muted/40",
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        disabled={disabled}
        className="size-4 accent-primary"
      />
      <span className="flex-1 text-sm font-medium">{label}</span>
      {detail && (
        <span className="text-xs text-muted-foreground">{detail}</span>
      )}
    </label>
  );
}

export function SummaryLine({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b py-2">
      <span className="text-muted-foreground">{label}</span>
      <strong className="font-mono text-right tabular-nums">{value}</strong>
    </div>
  );
}

function toggleValue<T>(values: T[], value: T) {
  return values.includes(value)
    ? values.filter((item) => item !== value)
    : [...values, value];
}

function customerTargetKeys(customer: OfferCustomer) {
  return [
    customer.key,
    ...(customer.linkedUserId ? [`consumer:${customer.linkedUserId}`] : []),
  ];
}

function toggleCustomerTargets(values: string[], customer: OfferCustomer) {
  const keys = customerTargetKeys(customer);
  if (keys.some((key) => values.includes(key))) {
    return values.filter((value) => !keys.includes(value));
  }
  return [...new Set([...values, ...keys])];
}
