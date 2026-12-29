/**
 * A product name says what the item is ("LPG Cylinder"); its brand is picked
 * separately and put in front by the system. This finds a brand that was
 * typed into the name anyway, also when it is spelled a little differently
 * ("Bashundara" for the brand Bashundhara), so the person can be asked to
 * take it out. Some brands are ordinary words ("Fresh Milk"), so callers ask
 * and never change a name by themselves.
 */
export type BrandInName = {
  /** The brand as it is saved. */
  brand: string;
  /** How it was typed in the name. */
  typed: string;
  /** The name without it; empty when the name was only the brand. */
  rest: string;
  /** Spelled the same, ignoring case, spaces and punctuation. */
  exact: boolean;
  atStart: boolean;
  atEnd: boolean;
};

const WORD = /[\p{L}\p{M}\p{N}]+/gu;

function key(value: string) {
  return (value.toLowerCase().match(WORD) ?? []).join("");
}

/** Edits to turn one word into the other; swapped neighbours count as one. */
function editDistance(a: string, b: string) {
  const rows = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const row = rows[i]!;
      const above = rows[i - 1]!;
      row[j] = Math.min(
        above[j]! + 1,
        row[j - 1]! + 1,
        above[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        row[j] = Math.min(row[j]!, rows[i - 2]![j - 2]! + 1);
      }
    }
  }
  return rows[a.length]![b.length]!;
}

/** Short brands must match exactly: "Prawn" is not PRAN, "Gas" is not Gazi. */
function allowedEdits(length: number) {
  if (length <= 5) return 0;
  return length <= 7 ? 1 : 2;
}

export function findBrandInName(
  name: string,
  brandNames: readonly string[],
): BrandInName | null {
  const words = [...name.matchAll(WORD)].map((match) => ({
    text: match[0].toLowerCase(),
    start: match.index,
    end: match.index + match[0].length,
  }));
  let best: { found: BrandInName; edits: number; length: number } | null = null;

  for (const brand of brandNames) {
    const brandKey = key(brand);
    if (!brandKey) continue;
    for (let from = 0; from < words.length; from += 1) {
      let text = "";
      // Up to three words together: "Total Gaz" is the brand TotalGaz.
      for (let to = from; to < Math.min(from + 3, words.length); to += 1) {
        text += words[to]!.text;
        const allowed = allowedEdits(brandKey.length);
        if (Math.abs(text.length - brandKey.length) > allowed) continue;
        const edits = text === brandKey ? 0 : editDistance(text, brandKey);
        if (edits > allowed || (edits > 0 && text[0] !== brandKey[0])) continue;
        if (
          best &&
          (best.edits < edits ||
            (best.edits === edits && best.length >= brandKey.length))
        ) {
          continue;
        }
        const start = words[from]!.start;
        const end = words[to]!.end;
        best = {
          edits,
          length: brandKey.length,
          found: {
            brand: brand.trim(),
            typed: name.slice(start, end),
            rest: `${name.slice(0, start)} ${name.slice(end)}`
              .replace(/\s+/g, " ")
              .replace(/^[^\p{L}\p{N}(]+|[^\p{L}\p{M}\p{N})]+$/gu, ""),
            exact: edits === 0,
            atStart: from === 0,
            atEnd: to === words.length - 1,
          },
        };
      }
    }
  }
  return best?.found ?? null;
}

/** What to tell someone who typed a brand into a product name. */
export function brandInNameMessage(found: BrandInName) {
  const what = found.exact
    ? `“${found.typed}” is a brand.`
    : `“${found.typed}” looks like the brand ${found.brand}.`;
  return `${what} Write only what the product is; the brand is picked separately.`;
}
