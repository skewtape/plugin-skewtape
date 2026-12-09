// Made with skewtape (https://skewtape.com): prediction-market data for builders.

// An integer amount in a token's smallest unit, written with its decimals: 1250000 at 6 decimals is 1.25.
export function amount(raw: bigint | number | string | null | undefined, decimals: number): string {
  if (raw === null || raw === undefined || raw === "") return "?";
  let n: bigint;
  try {
    n = BigInt(raw);
  } catch {
    return String(raw);
  }
  const negative = n < 0n;
  const digits = (negative ? -n : n).toString().padStart(decimals + 1, "0");
  const whole = digits.slice(0, digits.length - decimals);
  const fraction = decimals > 0 ? digits.slice(digits.length - decimals).replace(/0+$/, "") : "";
  return `${negative ? "-" : ""}${whole}${fraction ? `.${fraction}` : ""}`;
}

// Millionths as a decimal: 512500 is 0.5125.
export function micros(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "?";
  return amount(BigInt(Math.round(value)), 6);
}

// Text cut to a length, on one line.
export function clip(text: string | null | undefined, length: number): string {
  const line = (text ?? "").replace(/\s+/g, " ").trim();
  return line.length > length ? `${line.slice(0, length - 3)}...` : line;
}

// A value as JSON can hold it: bigints as decimal strings, so an ActionResult's data stays serializable.
export function plain(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value, (_key, item) => (typeof item === "bigint" ? item.toString() : item)));
}

// A list's text: a title line with the count, one line a row, and a note when more rows exist than were shown.
export function listing<T>(title: string, rows: T[], line: (row: T) => string, more: boolean, cap: number): string {
  if (rows.length === 0) return `No ${title} matched.`;
  const head = `${rows.length} ${title}${more ? `, the first ${rows.length} of more` : ""}:`;
  const tail = more
    ? `\nMore rows exist: narrow the filters, or ask for a larger limit (at most ${cap} a call).`
    : "";
  return `${head}\n${rows.map((row) => `- ${line(row)}`).join("\n")}${tail}`;
}
