/**
 * In-app history depth, so a page's Back button can act like the browser's
 * Back (client 2026-12-17: "take me back to the page I came from").
 *
 * Every history entry of this tab gets an index in `history.state`: the
 * entry the tab first loaded is 0, each later in-app entry one more than the
 * entry it was opened from. The index lives in the entry itself, so it is
 * right again after the browser's own Back/Forward or a reload. Index 0 means
 * there is nothing of ours to go back to (the page was opened directly, in a
 * new tab or from another site), and Back uses its fallback link instead.
 */

const KEY = "__bikalpoHistoryIndex";

/** The index of the entry the tab is on; -1 until the first sync. */
let currentIndex = -1;
/** Path of each indexed entry seen in this document. */
const pathByIndex = new Map<number, string>();

function readIndex(): number | undefined {
  const value = (window.history.state as Record<string, unknown> | null)?.[KEY];
  return typeof value === "number" ? value : undefined;
}

/**
 * Gives the current entry an index if it has none. Called on every route
 * change and again right before Back acts.
 */
export function syncHistoryIndex(): number {
  if (typeof window === "undefined") return 0;
  let index = readIndex();
  if (index === undefined) {
    // First entry this document sees and it carries no index: the tab
    // arrived here from outside the app.
    index = currentIndex < 0 ? 0 : currentIndex + 1;
    // Next.js keeps its own keys in history.state; add ours beside them.
    window.history.replaceState(
      { ...(window.history.state ?? {}), [KEY]: index },
      "",
    );
  }
  currentIndex = index;
  pathByIndex.set(index, window.location.pathname);
  return index;
}

/** Forms: going back into one would show an empty form again. */
const FORM_PATH = /\/(create|new|add|edit)(\/|$)/;

/**
 * True when Back can go to the previous in-app page. Not when there is none,
 * nor when that page is a create or edit form the user just saved from.
 */
export function canGoBackInApp(): boolean {
  const index = syncHistoryIndex();
  if (index <= 0) return false;
  const previous = pathByIndex.get(index - 1);
  return !(previous && FORM_PATH.test(previous));
}
