import { create } from "zustand";
import { persist } from "zustand/middleware";
import { adoptSaved, type CartItem, refreshLines } from "@/lib/consumer-cart";

interface CartState {
  /** Whose cart this is; another buyer on this browser starts empty. */
  userId: string | null;
  items: CartItem[];
  /** Counts the buyer's edits; behind it, `savedRevision` is what was saved. */
  revision: number;
  savedRevision: number;
  startFor: (userId: string) => void;
  edit: (change: (items: CartItem[]) => CartItem[]) => void;
  /** Takes the saved cart, unless this browser has edits still to save. */
  adopt: (saved: CartItem[]) => void;
  /** The server saved the cart as it was at `revision`. */
  finishSave: (userId: string, revision: number, saved: CartItem[]) => void;
}

const EMPTY = { items: [], revision: 0, savedRevision: 0 };

/**
 * The consumer's cart, kept in the browser first (user 2026-12-23). The
 * provider in use-orpc-cart saves it to the server behind the scenes.
 */
export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      userId: null,
      ...EMPTY,
      startFor: (userId) => set({ userId, ...EMPTY }),
      edit: (change) =>
        set((state) => ({
          items: change(state.items),
          revision: state.revision + 1,
        })),
      adopt: (saved) =>
        set((state) =>
          state.revision === state.savedRevision
            ? { items: adoptSaved(state.items, saved) }
            : state,
        ),
      finishSave: (userId, revision, saved) =>
        set((state) => {
          if (state.userId !== userId) return state;
          return {
            savedRevision: revision,
            items:
              state.revision === revision
                ? adoptSaved(state.items, saved)
                : refreshLines(state.items, saved),
          };
        }),
    }),
    {
      name: "consumer-cart",
      version: 1,
      partialize: ({ userId, items, revision, savedRevision }) => ({
        userId,
        items,
        revision,
        savedRevision,
      }),
    },
  ),
);

export const cartHasUnsavedEdits = () => {
  const { revision, savedRevision } = useCartStore.getState();
  return revision !== savedRevision;
};

// Another tab changed the cart: show the same one here.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === useCartStore.persist.getOptions().name) {
      void useCartStore.persist.rehydrate();
    }
  });
}
