type Cell = string | number;

/** Saves the lines as a CSV file that Excel opens, Bangla names included. */
export function downloadCsv(fileName: string, lines: Cell[][]) {
  const cell = (value: Cell) => {
    const text = String(value);
    // A name that starts like a formula must stay text in Excel.
    const safe =
      typeof value === "string" && /^[=+\-@\t\r]/.test(text)
        ? `'${text}`
        : text;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const csv = lines.map((line) => line.map(cell).join(",")).join("\n");
  // The mark at the start lets Excel read Bangla names.
  const url = URL.createObjectURL(
    new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}
