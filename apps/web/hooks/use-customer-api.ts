/**
 * ORPC-powered React hooks for the customer-facing API.
 *
 * Uses `orpc` TanStack Query utils from @/utils/orpc for
 * auto-generated query keys, type-safe inputs, and skipToken.
 */

"use client";

import {
  keepPreviousData,
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { type client, orpc } from "@/utils/orpc";

/** Inferred type for a single verified user from the ORPC response */
export type VerifiedUser = Awaited<
  ReturnType<typeof client.customer.getVerifiedUsers>
>["users"][number];

export type CustomerCheckoutQuoteResponse = Awaited<
  ReturnType<typeof client.customer.getCheckoutQuote>
>;

// ────────────────────────────────────────────────────────────────
// QUERY HOOKS
// ────────────────────────────────────────────────────────────────

/** Paginated, filterable product listing */
export function useCustomerProducts(filters: {
  category?: string | null;
  subcategory?: string | null;
  brand?: string | null;
  minPrice?: string | null;
  maxPrice?: string | null;
  inStock?: string | null;
  search?: string | null;
  sort?: string | null;
  page?: string;
  limit?: string;
}) {
  return useQuery(
    orpc.customer.getCustomerProducts.queryOptions({
      input: filters,
      staleTime: 1000 * 30,
    }),
  );
}

/** Quick product search (max 10 results) */
export function useSearchProducts(query: string) {
  return useQuery(
    orpc.customer.searchProducts.queryOptions({
      input: query.trim().length > 0 ? { query } : skipToken,
      staleTime: 1000 * 30,
    }),
  );
}

/** Product reviews */
export function useProductReviews(productId: number | undefined) {
  return useQuery(
    orpc.customer.getProductReviews.queryOptions({
      input: productId != null ? { productId } : skipToken,
    }),
  );
}

/** Active categories with subcategories */
export function useActiveCategories() {
  return useQuery(
    orpc.customer.getActiveCategories.queryOptions({
      staleTime: 1000 * 60 * 10,
    }),
  );
}

/** Category by slug */
export function useCategoryBySlug(slug: string) {
  return useQuery(
    orpc.customer.getCategoryBySlug.queryOptions({
      input: slug ? { slug } : skipToken,
    }),
  );
}

/** Categories with products (home page) */
export function useCategoriesWithProducts(limit?: number) {
  return useQuery(
    orpc.customer.getCategoriesWithProducts.queryOptions({
      input: { limit: limit ?? 8 },
      staleTime: 1000 * 30,
    }),
  );
}

/** Curated customer home tabs with products */
export function useCustomerHomeProductTabs() {
  return useQuery(
    orpc.customer.getHomeProductTabs.queryOptions({
      staleTime: 1000 * 60 * 5,
    }),
  );
}

/** Subcategories by category slug */
export function useSubcategoriesByCategory(slug: string) {
  return useQuery(
    orpc.customer.getSubcategoriesByCategory.queryOptions({
      input: slug ? { slug } : skipToken,
    }),
  );
}

/** Active brands */
export function useActiveBrands() {
  return useQuery(
    orpc.customer.getActiveBrands.queryOptions({
      staleTime: 1000 * 60 * 10,
    }),
  );
}

/** Customer orders */
export function useMyOrders() {
  return useQuery(orpc.customer.getMyOrders.queryOptions());
}

/** Order by order number */
export function useOrderByNumber(
  orderNumber: string,
  store?: { shopId: string; viewerId: string },
) {
  const options = orpc.customer.getOrderByNumber.queryOptions({
    input: orderNumber
      ? { orderNumber, ...(store ? { shopId: store.shopId } : {}) }
      : skipToken,
  });
  return useQuery({
    ...options,
    queryKey: store ? [...options.queryKey, store.viewerId] : options.queryKey,
  });
}

/** Order status with payment */
export function useOrderStatus(orderId: number | undefined) {
  return useQuery(
    orpc.customer.getOrderStatus.queryOptions({
      input: orderId != null ? { orderId } : skipToken,
    }),
  );
}

/** Active order */
export function useActiveOrder() {
  return useQuery(orpc.customer.getActiveOrder.queryOptions());
}

/** Cart – skips the request when the caller signals the user is not authenticated */
export function useCartQuery(enabled = true) {
  return useQuery(
    orpc.customer.getCart.queryOptions({
      input: enabled ? undefined : skipToken,
    }),
  );
}

/** Saved items – consumer only */
export function useSavedItems(enabled = true) {
  return useQuery(
    orpc.customer.getSavedItems.queryOptions({
      enabled,
    }),
  );
}

/** Saved product sizes, for the Save button on a product page */
export function useSavedItemKeys(enabled = true) {
  return useQuery(
    orpc.customer.getSavedItemKeys.queryOptions({
      enabled,
    }),
  );
}

/** Stores the consumer follows */
export function useFollowedStores(enabled = true) {
  return useQuery(
    orpc.customer.getFollowedStores.queryOptions({
      enabled,
    }),
  );
}

/** Customer profile */
export function useProfile(enabled = true) {
  return useQuery(orpc.customer.getProfile.queryOptions({ enabled }));
}

/** Customer addresses */
export function useMyAddresses(enabled = true) {
  return useQuery(orpc.customer.getMyAddresses.queryOptions({ enabled }));
}

/** Active announcements */
export function useAnnouncements() {
  return useQuery(
    orpc.customer.getAnnouncements.queryOptions({
      staleTime: 1000 * 60 * 5,
    }),
  );
}

// ────────────────────────────────────────────────────────────────
// MUTATION HOOKS
// ────────────────────────────────────────────────────────────────

/**
 * The cart changed: refetch it and the checkout quote. The quote is priced
 * from the server cart but keyed only on delivery/payment, so without this
 * the checkout keeps the old total and placing the order is refused with
 * "Checkout totals changed" (client 2026-12-18).
 */
function invalidateCartAndQuote(qc: ReturnType<typeof useQueryClient>) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: orpc.customer.getCart.key() }),
    qc.invalidateQueries({ queryKey: orpc.customer.getCheckoutQuote.key() }),
  ]);
}

/** Update cart item */
export function useUpdateCartItem() {
  const qc = useQueryClient();
  return useMutation({
    ...orpc.customer.updateCartItem.mutationOptions(),
    onSuccess: () => invalidateCartAndQuote(qc),
    onError: (err) => toast.error(err.message),
  });
}

/** Remove from cart */
export function useRemoveFromCart() {
  const qc = useQueryClient();
  return useMutation({
    ...orpc.customer.removeFromCart.mutationOptions(),
    onSuccess: () => {
      toast.success("Item removed from cart");
      return invalidateCartAndQuote(qc);
    },
    onError: (err) => toast.error(err.message),
  });
}

/** Clear cart */
export function useClearCart() {
  const qc = useQueryClient();
  return useMutation({
    ...orpc.customer.clearCart.mutationOptions(),
    onSuccess: () => {
      toast.success("Cart cleared");
      invalidateCartAndQuote(qc);
    },
    onError: (err) => toast.error(err.message),
  });
}

/** Place order */
export function usePlaceOrder() {
  const qc = useQueryClient();
  return useMutation({
    ...orpc.customer.placeOrder.mutationOptions(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: orpc.customer.getCart.key() });
      qc.invalidateQueries({ queryKey: orpc.customer.getMyOrders.key() });
      qc.invalidateQueries({ queryKey: orpc.customer.getActiveOrder.key() });
    },
    // The checkout page shows the error itself.
  });
}

/** Cancel order */
export function useCancelOrder() {
  const qc = useQueryClient();
  return useMutation({
    ...orpc.customer.cancelOrder.mutationOptions(),
    onSuccess: () => {
      toast.success("Order cancelled");
      qc.invalidateQueries({ queryKey: orpc.customer.getMyOrders.key() });
      qc.invalidateQueries({ queryKey: orpc.customer.getActiveOrder.key() });
      qc.invalidateQueries({ queryKey: orpc.customer.getOrderByNumber.key() });
      qc.invalidateQueries({
        queryKey: orpc.customer.getOpenOrderStatus.key(),
      });
      qc.invalidateQueries({
        queryKey: orpc.customer.getOpenOrderHistory.key(),
      });
    },
    onError: (err) => toast.error(err.message),
  });
}

/** Create review */
export function useCreateReview() {
  const qc = useQueryClient();
  return useMutation({
    ...orpc.customer.createReview.mutationOptions(),
    onSuccess: (_, variables) => {
      toast.success("Review submitted!");
      qc.invalidateQueries({
        queryKey: orpc.customer.getProductReviews.key({
          input: { productId: variables.productId },
        }),
      });
    },
    onError: (err) => toast.error(err.message),
  });
}

/** Update one of the current user's reviews */
export function useUpdateReview(productId: number) {
  const qc = useQueryClient();
  return useMutation({
    ...orpc.customer.updateReview.mutationOptions(),
    onSuccess: () => {
      toast.success("Review updated!");
      qc.invalidateQueries({
        queryKey: orpc.customer.getProductReviews.key({
          input: { productId },
        }),
      });
    },
    onError: (err) => toast.error(err.message),
  });
}

/** Add address */
export function useAddAddress() {
  const qc = useQueryClient();
  return useMutation({
    ...orpc.customer.addAddress.mutationOptions(),
    onSuccess: () => {
      toast.success("Address added");
      qc.invalidateQueries({ queryKey: orpc.customer.getMyAddresses.key() });
    },
    onError: (err) => toast.error(err.message),
  });
}

/** Update address */
export function useUpdateAddress() {
  const qc = useQueryClient();
  return useMutation({
    ...orpc.customer.updateAddress.mutationOptions(),
    onSuccess: () => {
      toast.success("Address updated");
      qc.invalidateQueries({ queryKey: orpc.customer.getMyAddresses.key() });
    },
    onError: (err) => toast.error(err.message),
  });
}

/** Delete address */
export function useDeleteAddress() {
  const qc = useQueryClient();
  return useMutation({
    ...orpc.customer.deleteAddress.mutationOptions(),
    onSuccess: () => {
      toast.success("Address deleted");
      qc.invalidateQueries({ queryKey: orpc.customer.getMyAddresses.key() });
    },
    onError: (err) => toast.error(err.message),
  });
}

/** Set default address */
export function useSetDefaultAddress() {
  const qc = useQueryClient();
  return useMutation({
    ...orpc.customer.setDefaultAddress.mutationOptions(),
    onSuccess: () => {
      toast.success("Default address updated");
      qc.invalidateQueries({ queryKey: orpc.customer.getMyAddresses.key() });
    },
    onError: (err) => toast.error(err.message),
  });
}

/** Update profile */
export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    ...orpc.customer.updateProfile.mutationOptions(),
    onSuccess: () => {
      toast.success("Profile updated");
      qc.invalidateQueries({ queryKey: orpc.customer.getProfile.key() });
    },
    onError: (err) => toast.error(err.message),
  });
}

/** Save the one-page profile; done once the saved values are loaded again */
export function useSaveMyProfile() {
  const qc = useQueryClient();
  return useMutation({
    ...orpc.customer.saveMyProfile.mutationOptions(),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: orpc.customer.getProfile.key() }),
        qc.invalidateQueries({ queryKey: orpc.customer.getMyAddresses.key() }),
      ]);
      toast.success("Profile updated");
    },
    onError: (err) => toast.error(err.message),
  });
}

// ────────────────────────────────────────────────────────────────
// MIGRATED PAGE QUERY HOOKS
// ────────────────────────────────────────────────────────────────

/** Customer estimates (approved/converted) */
export function useCustomerEstimates() {
  return useQuery(orpc.customer.getEstimatesByCustomer.queryOptions());
}

/** Single estimate by ID */
export function useEstimateById(id: number | undefined) {
  return useQuery(
    orpc.customer.getEstimateById.queryOptions({
      input: id != null ? { id } : skipToken,
    }),
  );
}

/** Estimated delivery cost based on area */
export function useEstimatedDeliveryCost(area?: string) {
  return useQuery(
    orpc.customer.getEstimatedDeliveryCost.queryOptions({
      input: { area },
      staleTime: 1000 * 60 * 2,
    }),
  );
}

/** Server-authoritative totals and seller checkout capabilities. */
export function useCheckoutQuote(
  input: {
    area?: string;
    deliveryMode: "self_pickup" | "courier";
    paymentPlan: "pay_now" | "partial" | "pay_later";
    partialAmount?: number;
    promotionCode?: string;
  },
  enabled = true,
) {
  return useQuery(
    orpc.customer.getCheckoutQuote.queryOptions({
      input,
      // Off while the cart is being saved; the last quote stays on screen.
      enabled,
      placeholderData: keepPreviousData,
      staleTime: 1000 * 30,
      // A quote lasts 10 minutes; refresh at 5 so an open checkout never
      // sends an expired one.
      refetchInterval: 1000 * 60 * 5,
      retry: false,
    }),
  );
}

/** Customer support tickets (paginated) */
export function useCustomerTickets(params?: {
  page?: number;
  limit?: number;
  status?: string;
}) {
  return useQuery(
    orpc.customer.getCustomerTickets.queryOptions({
      input: params ?? {},
    }),
  );
}

/** Ticket details with replies */
export function useTicketDetails(ticketId: number | undefined) {
  return useQuery(
    orpc.customer.getTicketDetails.queryOptions({
      input: ticketId != null ? { ticketId } : skipToken,
    }),
  );
}

/** Customer item requests (paginated) */
export function useCustomerItemRequests(params?: {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
}) {
  return useQuery(
    orpc.customer.getCustomerItemRequests.queryOptions({
      input: params ?? {},
    }),
  );
}

/** Verified users for home page (top 3) */
export function useVerifiedUsersForHome() {
  return useQuery(
    orpc.verifiedUser.getForHome.queryOptions({
      staleTime: 1000 * 60 * 5,
    }),
  );
}

// ────────────────────────────────────────────────────────────────
// MIGRATED PAGE MUTATION HOOKS
// ────────────────────────────────────────────────────────────────

/** Create a support ticket */
export function useCreateSupportTicket() {
  const qc = useQueryClient();
  return useMutation({
    ...orpc.customer.createSupportTicket.mutationOptions(),
    onSuccess: () => {
      toast.success("Ticket created");
      qc.invalidateQueries({
        queryKey: orpc.customer.getCustomerTickets.key(),
      });
    },
    onError: (err) => toast.error(err.message),
  });
}

/** Add a reply to a support ticket */
export function useAddTicketReply() {
  const qc = useQueryClient();
  return useMutation({
    ...orpc.customer.addTicketReply.mutationOptions(),
    onSuccess: (_, variables) => {
      toast.success("Reply sent");
      qc.invalidateQueries({
        queryKey: orpc.customer.getTicketDetails.key({
          input: { ticketId: variables.ticketId },
        }),
      });
    },
    onError: (err) => toast.error(err.message),
  });
}

// ────────────────────────────────────────────────────────────────
// PHASE 2 HOOKS
// ────────────────────────────────────────────────────────────────

/** Active brand updates */
export function useBrandUpdates() {
  return useQuery(
    orpc.customer.getBrandUpdates.queryOptions({
      staleTime: 1000 * 60 * 5,
    }),
  );
}

/** Verified users with filtering & pagination */
export function useVerifiedUsers(params?: {
  search?: string;
  area?: string;
  sortBy?: "top_buyers" | "most_orders" | "newest";
  page?: number;
  limit?: number;
}) {
  return useQuery(
    orpc.customer.getVerifiedUsers.queryOptions({
      input: params ?? {},
    }),
  );
}

/** Count of verified users */
export function useVerifiedUsersCount() {
  return useQuery(orpc.customer.getVerifiedUsersCount.queryOptions());
}

/** Convert an estimate to an order */
export function useConvertEstimateToOrder() {
  const qc = useQueryClient();
  return useMutation({
    ...orpc.customer.convertEstimateToOrder.mutationOptions(),
    onSuccess: () => {
      toast.success("Estimate converted to order successfully!");
      qc.invalidateQueries({
        queryKey: orpc.customer.getEstimatesByCustomer.key(),
      });
      qc.invalidateQueries({
        queryKey: orpc.customer.getMyOrders.key(),
      });
    },
    onError: (err) => toast.error(err.message),
  });
}

/** Create a new item request */
export function useCreateItemRequest() {
  const qc = useQueryClient();
  return useMutation({
    ...orpc.customer.createItemRequest.mutationOptions(),
    onSuccess: () => {
      toast.success("Request submitted successfully!");
      qc.invalidateQueries({
        queryKey: orpc.customer.getCustomerItemRequests.key(),
      });
    },
    onError: (err) => toast.error(err.message),
  });
}

// ────────────────────────────────────────────────────────────────
// OPEN ORDER HOOKS
// ────────────────────────────────────────────────────────────────

/** Place an open order (auto-match shops) */
export function usePlaceOpenOrder() {
  const qc = useQueryClient();
  return useMutation({
    ...orpc.customer.placeOpenOrder.mutationOptions(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: orpc.customer.getCart.key() });
      qc.invalidateQueries({ queryKey: orpc.customer.getMyOrders.key() });
      qc.invalidateQueries({
        queryKey: orpc.customer.getOpenOrderHistory.key(),
      });
    },
    // The checkout page shows the error itself.
  });
}

/** Consumer's Open Order requests, kept separate from direct orders. */
export function useOpenOrderHistory() {
  return useQuery(
    orpc.customer.getOpenOrderHistory.queryOptions({
      // Only a request that waits for offers, a choice or the shop changes by itself.
      refetchInterval: (query) =>
        query.state.data?.history.some((entry) =>
          ["matching_shop", "negotiating", "pending"].includes(
            entry.fulfillmentStatus,
          ),
        )
          ? 5000
          : false,
    }),
  );
}

/** Get open order status (polls) */
export function useOpenOrderStatus(
  orderId: number | undefined,
  refetchInterval?: number,
) {
  return useQuery(
    orpc.customer.getOpenOrderStatus.queryOptions({
      input: orderId != null ? { orderId } : skipToken,
      refetchInterval: refetchInterval ?? 5000,
    }),
  );
}

export function useAcceptOpenOrderOffer() {
  const qc = useQueryClient();
  return useMutation({
    ...orpc.customer.acceptOpenOrderOffer.mutationOptions(),
    onSuccess: (_, variables) => {
      toast.success("Your order is sent to the shop. Please wait for it to accept.");
      qc.invalidateQueries({
        queryKey: orpc.customer.getOpenOrderStatus.key({
          input: { orderId: variables.orderId },
        }),
      });
      qc.invalidateQueries({ queryKey: orpc.customer.getMyOrders.key() });
      qc.invalidateQueries({
        queryKey: orpc.customer.getOpenOrderHistory.key(),
      });
    },
    onError: (error) => toast.error(error.message),
  });
}

/** Sends the payment of an open order its shop has accepted. */
export function usePayOpenOrder() {
  const qc = useQueryClient();
  return useMutation({
    ...orpc.customer.payOpenOrder.mutationOptions(),
    onSuccess: (_, { orderId }) =>
      qc.invalidateQueries({
        queryKey: orpc.customer.getOpenOrderStatus.key({ input: { orderId } }),
      }),
    onError: (error) => toast.error(error.message),
  });
}

function invalidateSavedItems(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: orpc.customer.getSavedItems.key() });
  qc.invalidateQueries({ queryKey: orpc.customer.getSavedItemKeys.key() });
}

/** Save a product size for later */
export function useSaveItem() {
  const qc = useQueryClient();
  return useMutation({
    ...orpc.customer.saveItem.mutationOptions(),
    onSuccess: () => {
      toast.success("Saved for later");
      invalidateSavedItems(qc);
    },
    onError: (error) => toast.error(error.message),
  });
}

/** Change the quantity of a saved item */
export function useUpdateSavedItem() {
  const qc = useQueryClient();
  return useMutation({
    ...orpc.customer.updateSavedItem.mutationOptions(),
    onSuccess: () => {
      invalidateSavedItems(qc);
    },
    onError: (error) => toast.error(error.message),
  });
}

/** Remove a saved item */
export function useRemoveSavedItem() {
  const qc = useQueryClient();
  return useMutation({
    ...orpc.customer.removeSavedItem.mutationOptions(),
    onSuccess: () => {
      toast.success("Removed from saved items");
      invalidateSavedItems(qc);
    },
    onError: (error) => toast.error(error.message),
  });
}

/** Follow or unfollow a store from the followed-stores list */
export function useSetShopFollow() {
  const qc = useQueryClient();
  return useMutation({
    ...orpc.customer.setShopFollow.mutationOptions(),
    onSuccess: (_, variables) => {
      toast.success(variables.follow ? "Store followed" : "Store unfollowed");
      qc.invalidateQueries({
        queryKey: orpc.customer.getFollowedStores.key(),
      });
      qc.invalidateQueries({ queryKey: orpc.customer.getShopBySlug.key() });
    },
    onError: (error) => toast.error(error.message),
  });
}

export function useCancelOpenOrder() {
  const qc = useQueryClient();
  return useMutation({
    ...orpc.customer.cancelOpenOrder.mutationOptions(),
    onSuccess: (_, variables) => {
      toast.success("Open order cancelled.");
      qc.invalidateQueries({
        queryKey: orpc.customer.getOpenOrderStatus.key({
          input: { orderId: variables.orderId },
        }),
      });
      qc.invalidateQueries({
        queryKey: orpc.customer.getOpenOrderHistory.key(),
      });
    },
    onError: (error) => toast.error(error.message),
  });
}
