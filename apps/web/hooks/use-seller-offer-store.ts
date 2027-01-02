import { create } from "zustand";
import { persist } from "zustand/middleware";

/** Enough for a day of requests; older ones have long closed. */
const REMEMBERED = 100;

type SellerOfferState = {
  /** The offer on the full screen, from the active list or the history. */
  open: { bidId: number; past: boolean } | null;
  /** Requests the seller closed: they do not pop up a second time. */
  closed: number[];
  show: (bidId: number, past?: boolean) => void;
  close: () => void;
};

/** Which open-order offer fills the screen, from any dashboard page. */
export const useSellerOfferStore = create<SellerOfferState>()(
  persist(
    (set) => ({
      open: null,
      closed: [],
      show: (bidId, past = false) => set({ open: { bidId, past } }),
      close: () =>
        set(({ open, closed }) => ({
          open: null,
          closed:
            open && !open.past && !closed.includes(open.bidId)
              ? [...closed, open.bidId].slice(-REMEMBERED)
              : closed,
        })),
    }),
    {
      name: "bikalpo:open-order-popups",
      partialize: ({ closed }) => ({ closed }),
    },
  ),
);
