/**
 * The consumer's cart. It lives in the browser (use-cart-store) so every
 * change shows at once; this provider saves it to the server shortly after,
 * which prices it for checkout and keeps it for the buyer's other devices.
 */
"use client";

import { ORPCError } from "@orpc/client";
import { useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { useLoginRequired } from "@/components/features/auth/login-required-modal";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cartHasUnsavedEdits, useCartStore } from "@/hooks/use-cart-store";
import { useCartQuery } from "@/hooks/use-customer-api";
import { authClient } from "@/lib/auth-client";
import {
  addLines,
  type CartItem,
  type CartLinePreview,
  type CartSaleMode,
  cartMode,
  cartSyncLines,
  type NewCartLine,
  needsCartReplaced,
  removeLine,
  setLineQuantity,
  setLineSaleMode,
  setLineSize,
  stepQuantity,
} from "@/lib/consumer-cart";
import { client, orpc } from "@/utils/orpc";

export type { CartItem } from "@/lib/consumer-cart";

/** Quick taps on + are saved together. */
const SAVE_DELAY_MS = 400;
const RETRY_DELAY_MS = 5000;
const NO_ITEMS: CartItem[] = [];

export interface CartContextType {
  mode: "open_order" | "direct" | null;
  /** Newest first; a line keeps its place whatever changes on it. */
  items: CartItem[];
  addItem: (
    productId: number,
    quantity?: number,
    variantId?: number,
    shopId?: string,
    purchaseMode?: "open_order" | "direct",
    cylinderSaleMode?: CartSaleMode,
    preview?: CartLinePreview,
  ) => Promise<void>;
  /**
   * Adds one retailer's products, or open-order products, together. False when
   * the buyer kept the cart they had.
   */
  addItems: (lines: NewCartLine[]) => Promise<boolean>;
  /** Turns the cart into the same one from another seller. */
  moveItems: (move: (items: CartItem[]) => CartItem[]) => Promise<void>;
  removeItem: (cartItemId: number) => Promise<void>;
  updateQuantity: (cartItemId: number, quantity: number) => Promise<void>;
  updateCylinderSaleMode: (
    cartItemId: number,
    mode: CartSaleMode,
  ) => Promise<void>;
  /** Changes a line to another size of the same product. */
  updateSize: (cartItemId: number, variantId: number) => Promise<void>;
  clearCart: () => Promise<void>;
  /** The order took the cart; the server has emptied its copy. */
  emptyAfterOrder: () => void;
  /** Saves what is still unsaved; rejects when it can't be. */
  saveNow: () => Promise<void>;
  totalItems: number;
  totalPrice: number;
  isHydrated: boolean;
  /** The server has this exact cart, so its checkout quote is for it. */
  isSaved: boolean;
}

export const CartContext = createContext<CartContextType | undefined>(
  undefined,
);

export function OrpcCartProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { data: session, isPending: isSessionPending } =
    authClient.useSession();
  const userId = session?.user.id ?? null;
  const { showLoginModal } = useLoginRequired();
  const [replacementOpen, setReplacementOpen] = useState(false);
  const replacementResolver = useRef<((replace: boolean) => void) | null>(null);

  const storeUserId = useCartStore((state) => state.userId);
  const storeItems = useCartStore((state) => state.items);
  const revision = useCartStore((state) => state.revision);
  const isSaved = useCartStore(
    (state) => state.revision === state.savedRevision,
  );
  const ownsStore = userId !== null && storeUserId === userId;
  const items = ownsStore ? storeItems : NO_ITEMS;

  const { data: savedCart, isFetched } = useCartQuery(ownsStore);

  // Another buyer signed in on this browser: none of the last one's cart.
  useEffect(() => {
    if (!userId || storeUserId === userId) return;
    queryClient.removeQueries({ queryKey: orpc.customer.getCart.key() });
    useCartStore.getState().startFor(userId);
  }, [queryClient, storeUserId, userId]);

  useEffect(() => {
    if (ownsStore && savedCart) useCartStore.getState().adopt(savedCart.items);
  }, [ownsStore, savedCart]);

  const saving = useRef<Promise<void> | null>(null);
  const saveNow = useCallback(() => {
    const run = async () => {
      // Edits made while one save is on its way go out with the next.
      while (cartHasUnsavedEdits()) {
        const sent = useCartStore.getState();
        if (!sent.userId) return;
        const { cart, notices } = await client.customer.syncCart({
          lines: cartSyncLines(sent.items),
        });
        // A cart fetched before this save must not overwrite it.
        await queryClient.cancelQueries({
          queryKey: orpc.customer.getCart.key(),
        });
        // Marked old first: checkout asks for its quote again once saved.
        void queryClient.invalidateQueries({
          queryKey: orpc.customer.getCheckoutQuote.key(),
        });
        useCartStore
          .getState()
          .finishSave(sent.userId, sent.revision, cart.items);
        queryClient.setQueryData(
          orpc.customer.getCart.queryOptions({ input: undefined }).queryKey,
          cart,
        );
        for (const notice of notices) toast.info(notice);
      }
    };
    saving.current ??= run().finally(() => {
      saving.current = null;
    });
    return saving.current;
  }, [queryClient]);

  const [retry, setRetry] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: every edit restarts the wait, and `retry` starts it again after a failure.
  useEffect(() => {
    if (!ownsStore || !isFetched || isSaved) return;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    const timer = setTimeout(() => {
      saveNow().catch((error) => {
        // The cart stays in the browser; only a lost connection or a server
        // fault is worth trying again.
        toast.error("Your cart couldn't be saved. Please try again.", {
          id: "cart-save",
          description: error instanceof Error ? error.message : undefined,
        });
        if (error instanceof ORPCError && error.status < 500) return;
        retryTimer = setTimeout(
          () => setRetry((count) => count + 1),
          RETRY_DELAY_MS,
        );
      });
    }, SAVE_DELAY_MS);
    return () => {
      clearTimeout(timer);
      clearTimeout(retryTimer);
    };
  }, [isFetched, isSaved, ownsStore, retry, revision, saveNow]);

  /**
   * The first edit waits for the saved cart, or it would replace products the
   * buyer added on another device.
   */
  const loadSaved = async () => {
    if (isFetched) return;
    try {
      const saved = await queryClient.ensureQueryData(
        orpc.customer.getCart.queryOptions({ input: undefined }),
      );
      useCartStore.getState().adopt(saved.items);
    } catch {
      // Offline: go on with the cart this browser remembers.
    }
  };

  const moveItems = useCallback(
    async (move: (items: CartItem[]) => CartItem[]) =>
      useCartStore.getState().edit(move),
    [],
  );

  const edit = async (change: (items: CartItem[]) => CartItem[]) => {
    await loadSaved();
    useCartStore.getState().edit(change);
  };

  const askToReplace = () =>
    new Promise<boolean>((resolve) => {
      replacementResolver.current = resolve;
      setReplacementOpen(true);
    });

  const addItems = async (lines: NewCartLine[]) => {
    const [first] = lines;
    if (!first) return false;
    if (!userId) {
      showLoginModal();
      return false;
    }
    await loadSaved();
    const replace = needsCartReplaced(
      useCartStore.getState().items,
      first.shopId,
    );
    if (replace && !(await askToReplace())) return false;
    await edit((current) => addLines(replace ? NO_ITEMS : current, lines));
    return true;
  };

  const addItem: CartContextType["addItem"] = async (
    productId,
    quantity = 1,
    variantId,
    shopId,
    purchaseMode = shopId ? "direct" : "open_order",
    saleMode = "new",
    preview,
  ) => {
    if (!userId) {
      showLoginModal();
      return;
    }
    if (variantId == null || (purchaseMode === "direct" && !shopId)) {
      toast.error("Choose a size before adding this product.");
      return;
    }
    const added = await addItems([
      {
        productId,
        variantId,
        shopId: purchaseMode === "direct" ? (shopId ?? null) : null,
        quantity,
        saleMode,
        preview,
      },
    ]);
    // On a phone the floating cart shows it instead (client 2027-01-02).
    if (!added || window.matchMedia("(max-width: 767px)").matches) return;
    toast.success(
      purchaseMode === "open_order"
        ? "Added to open order"
        : "Item added to cart",
    );
  };

  const removeItem = async (cartItemId: number) => {
    await edit((current) => removeLine(current, cartItemId));
    toast.success("Item removed from cart");
  };

  const updateQuantity = async (cartItemId: number, quantity: number) => {
    if (quantity <= 0) return removeItem(cartItemId);
    const item = useCartStore
      .getState()
      .items.find((line) => line.id === cartItemId);
    if (!item) return;
    const next = stepQuantity(item.quantity, quantity, item.orderRules);
    if (next === item.quantity) {
      const { minimum, maximum } = item.orderRules ?? {};
      toast.info(
        quantity < item.quantity
          ? `The smallest order for ${item.productName} is ${minimum}.`
          : `The largest order for ${item.productName} is ${maximum}.`,
      );
      return;
    }
    await edit((current) => setLineQuantity(current, cartItemId, next));
  };

  const updateCylinderSaleMode = (cartItemId: number, mode: CartSaleMode) =>
    edit((current) => setLineSaleMode(current, cartItemId, mode));

  const updateSize = (cartItemId: number, variantId: number) =>
    edit((current) => setLineSize(current, cartItemId, variantId));

  const clearCart = async () => {
    await edit(() => []);
    toast.success("Cart cleared");
  };

  const emptyAfterOrder = () => {
    if (userId) useCartStore.getState().startFor(userId);
  };

  const resolveReplacement = (replace: boolean) => {
    replacementResolver.current?.(replace);
    replacementResolver.current = null;
    setReplacementOpen(false);
  };

  return (
    <CartContext.Provider
      value={{
        mode: cartMode(items),
        items,
        addItem,
        addItems,
        moveItems,
        removeItem,
        updateQuantity,
        updateCylinderSaleMode,
        updateSize,
        clearCart,
        emptyAfterOrder,
        saveNow,
        totalItems: items.reduce((sum, item) => sum + item.quantity, 0),
        totalPrice: items.reduce(
          (sum, item) => sum + item.price * item.quantity,
          0,
        ),
        // A remembered cart shows at once; an empty one waits for the server.
        isHydrated:
          !isSessionPending && (!userId || items.length > 0 || isFetched),
        isSaved: isSaved && isFetched,
      }}
    >
      {children}
      <AlertDialog
        open={replacementOpen}
        onOpenChange={(open) => {
          if (!open) resolveReplacement(false);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Replace your current cart?</AlertDialogTitle>
            <AlertDialogDescription>
              Open-order items and direct retailer items cannot be mixed.
              Replacing the cart removes its current items first.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => resolveReplacement(false)}>
              Keep current cart
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-emerald-600 hover:bg-emerald-700"
              onClick={() => resolveReplacement(true)}
            >
              Replace and continue
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error("useCart must be used within an OrpcCartProvider");
  }
  return context;
}
