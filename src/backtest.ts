// Backtest across venues on a skewtape sample.
//
// Made with skewtape (https://skewtape.com): prediction-market data for builders.
//
// For every matched event, a Yes on one venue and a No on another venue pay one dollar together,
// when the two members resolve alike. This reads the hourly closes of a sample, prices each member's
// Yes and No, and measures how far the cheaper combination strays from one dollar, before and after
// each venue's taker fee. It is notebook 01 of the skewtape sample, as a function.
//
// Static and dated: it reads one sample, already loaded, and makes no network call. The data keeps
// the licence the sample ships with.

export const DEFAULT_CARRY_HOURS = 6;

// Kalshi quotes Yes and No from one book: its No is one dollar less its Yes.
const ONE_BOOK_VENUES = new Set(["kalshi"]);
const HOUR_MS = 3_600_000;

export interface OutcomeMapEntry {
  key: string;
  value: string;
}
export interface Member {
  venue: string;
  market_id: string;
  status: string;
  outcome_map: OutcomeMapEntry[];
}
export interface EventRow {
  event_id: string;
  resolution_equal: boolean;
  members: Member[];
}
export interface Outcome {
  label: string;
  token_id: string;
}
export interface MarketRow {
  venue: string;
  market_id: string;
  outcomes: Outcome[];
  close_at: number | null; // epoch milliseconds
  fee_category: string | null;
}
export interface FeeRow {
  venue: string;
  category: string;
  effective_from: number; // epoch milliseconds
  effective_to: number | null;
  formula: string;
  rounding: string;
  min_fee_micros: number | null;
  taker_params: Record<string, number>;
  maker_rebate_params: Record<string, number>;
}
export interface CandleRow {
  venue: string;
  market_id: string;
  token_id: string;
  ts: number; // epoch milliseconds, 1h candles only
  close: number;
}
export interface Manifest {
  date: string;
  period: { from: string; to: string };
  venues: { venue: string; mask_fields?: string[] | null }[];
}
export interface Sample {
  manifest: Manifest;
  events: EventRow[];
  markets: MarketRow[];
  fees: FeeRow[];
  candles: CandleRow[];
}

export interface LinkSummary {
  event_id: string;
  venues: string;
  hours: number;
  carried_hours: number;
  median_gap: number;
  median_gap_after_fees: number; // NaN when a fee is unknown
  fee_unknown: string;
}
export interface BacktestResult {
  date: string;
  periodFrom: string;
  periodTo: string;
  events: number;
  resolvingAlike: number;
  links: number;
  linkHours: number;
  carriedLinkHours: number;
  linksEveryFeeKnown: number;
  linksFeeUnknown: number;
  medianGap: number | null;
  medianGapAfterFees: number | null;
  byLink: LinkSummary[];
}

interface Token {
  venue: string;
  market_id: string;
  yesToken: string;
  noToken: string | null;
  fee_category: string | null;
  event_id: string;
}
interface Hour {
  ts: number;
  close: number;
  traded: boolean;
}
interface Priced {
  event_id: string;
  venue: string;
  market_id: string;
  ts: number;
  yes: number;
  no: number;
  traded: boolean;
  fee_category: string | null;
  fee_yes: number;
  fee_no: number;
}

function outcomeNames(outcomes: Outcome[]): Map<string, string> {
  const labels = outcomes.map((o) => o.label);
  const repeated = new Set(labels).size !== labels.length;
  return new Map(outcomes.map((o) => [repeated ? o.token_id : o.label, o.token_id]));
}

// The event's outcome for side ("yes" or "no"), folded to lower case, or null when the members' maps
// name none, or more than one.
function eventSide(members: Member[], side: string): string | null {
  const entries = members.flatMap((m) => m.outcome_map.map((e) => [e.key.toLowerCase(), e.value.toLowerCase()] as const));
  const byValue = new Set(entries.filter(([, v]) => v === side).map(([, v]) => v));
  const named = byValue.size ? byValue : new Set(entries.filter(([k]) => k === side).map(([, v]) => v));
  return named.size === 1 ? [...named][0] : null;
}

function memberTokens(events: EventRow[], markets: MarketRow[]): Token[] {
  const marketOf = new Map(markets.map((m) => [`${m.venue}|${m.market_id}`, m]));
  const out: Token[] = [];
  for (const ev of events) {
    const yes = eventSide(ev.members, "yes");
    const no = eventSide(ev.members, "no");
    for (const m of ev.members) {
      const market = marketOf.get(`${m.venue}|${m.market_id}`);
      if (m.status !== "active" || !market) continue;
      const names = outcomeNames(market.outcomes);
      const tokenOf = new Map(m.outcome_map.map((e) => [e.value.toLowerCase(), names.get(e.key)] as const));
      const yesToken = yes === null ? undefined : tokenOf.get(yes);
      if (yes === null || yesToken === undefined) continue;
      out.push({
        event_id: ev.event_id,
        venue: m.venue,
        market_id: m.market_id,
        yesToken,
        noToken: no === null ? null : (tokenOf.get(no) ?? null),
        fee_category: market.fee_category,
      });
    }
  }
  return out;
}

// Each token's price every hour of the period: the hour's close where it traded, else its last close of
// up to carryHours hours before (carried, traded false), never past its market's scheduled close.
function tokenHours(candles: CandleRow[], markets: MarketRow[], period: number[], carryHours: number): Map<string, Hour[]> {
  const closeAt = new Map(markets.map((m) => [`${m.venue}|${m.market_id}`, m.close_at]));
  const byToken = new Map<string, Map<number, number>>();
  for (const c of candles) {
    const key = `${c.venue}|${c.market_id}|${c.token_id}`;
    if (!byToken.has(key)) byToken.set(key, new Map());
    byToken.get(key)!.set(c.ts, c.close); // a later candle of an hour replaces an earlier one
  }
  const out = new Map<string, Hour[]>();
  for (const [key, closes] of byToken) {
    const [venue, marketId] = key.split("|");
    const end = closeAt.get(`${venue}|${marketId}`) ?? null;
    const hours: Hour[] = [];
    let lastIndex = -1;
    let lastClose = NaN;
    period.forEach((ts, i) => {
      const own = closes.get(ts);
      let hour: Hour | null = null;
      if (own !== undefined) {
        lastIndex = i;
        lastClose = own;
        hour = { ts, close: own, traded: true };
      } else if (carryHours > 0 && lastIndex >= 0 && i - lastIndex <= carryHours) {
        hour = { ts, close: lastClose, traded: false };
      }
      if (hour && (hour.traded || end === null || ts < end)) hours.push(hour);
    });
    out.set(key, hours);
  }
  return out;
}

function takerFee(formula: string, params: Record<string, number>, p: number): number {
  switch (formula) {
    case "quadratic":
      return (params.rate_micros / 1e6) * p * (1 - p);
    case "complement":
      return (params.rate_micros / 1e6) * (1 - p);
    case "flat_bps":
      return (params.bps / 1e4) * p;
    case "min_price":
      return (params.rate_micros / 1e6) * Math.min(p, 1 - p);
    case "notional_quadratic":
      return (params.rate_micros / 1e6) * p * p * (1 - p);
    case "cent_bucket_bps": {
      const cents = Math.floor(p * 100 + 0.5); // the price in whole cents, a half cent up
      return Math.floor((params.peak_bps * Math.max(Math.min(cents, 100 - cents), 0)) / 50) / 1e4 * p;
    }
    case "zero":
      return 0 * p;
    default:
      return NaN; // a formula this module does not know: unknown
  }
}

function charges(row: FeeRow): string {
  const sorted = (o: Record<string, number>) => Object.entries(o).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return JSON.stringify([row.formula, row.rounding, row.min_fee_micros, sorted(row.taker_params), sorted(row.maker_rebate_params)]);
}

// A Polymarket fee_category can join the names of rows that charge alike ("finance|mentions"): a row
// under the joined name, while every row it names is in force and charges the same.
function withJoinedRows(fees: FeeRow[], priced: Priced[]): FeeRow[] {
  const keys = [...new Set(priced.filter((p) => p.venue === "polymarket" && p.fee_category?.includes("|")).map((p) => p.fee_category!))].sort();
  const joined: FeeRow[] = [];
  for (const key of keys) {
    const named = key.split("|").map((name) => fees.filter((f) => f.venue === "polymarket" && f.category === name));
    const product = named.reduce<FeeRow[][]>((acc, rows) => acc.flatMap((a) => rows.map((r) => [...a, r])), [[]]);
    for (const rows of product) {
      const start = Math.max(...rows.map((r) => r.effective_from));
      const ends = rows.map((r) => r.effective_to).filter((e): e is number => e !== null);
      if (new Set(rows.map(charges)).size === 1 && ends.every((e) => start < e)) {
        joined.push({ ...rows[0], category: key, effective_from: start, effective_to: ends.length ? Math.min(...ends) : null });
      }
    }
  }
  return [...fees, ...joined];
}

function addFees(rows: Priced[], allFees: FeeRow[], manifest: Manifest): void {
  const fees = withJoinedRows(allFees, rows);
  const withheld = new Set(manifest.venues.filter((v) => (v.mask_fields ?? []).includes("fee_category")).map((v) => v.venue));
  const isJoined = (r: Priced) => r.venue === "polymarket" && (r.fee_category?.includes("|") ?? false);
  const priced = new Set<Priced>();
  for (const star of [false, true]) {
    for (const row of fees) {
      if ((row.category === "*") !== star) continue;
      for (const r of rows) {
        if (r.venue !== row.venue || r.ts < row.effective_from) continue;
        if (row.effective_to !== null && r.ts >= row.effective_to) continue;
        if (star ? priced.has(r) || withheld.has(r.venue) || isJoined(r) : r.fee_category !== row.category) continue;
        r.fee_yes = takerFee(row.formula, row.taker_params, r.yes);
        r.fee_no = takerFee(row.formula, row.taker_params, r.no);
        priced.add(r);
      }
    }
  }
}

// Whether a sorts before b by (venue, market_id), the two compared one at a time: never joined into one
// string, which two different members can share.
function sortsFirst(a: Priced, b: Priced): boolean {
  return a.venue < b.venue || (a.venue === b.venue && a.market_id < b.market_id);
}

function median(values: number[]): number {
  const v = values.filter((x) => !Number.isNaN(x)).sort((a, b) => a - b);
  if (!v.length) return NaN;
  const mid = v.length >> 1;
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

// Measure the parity gap of every link of a loaded sample.
export function runBacktest(sample: Sample, carryHours = DEFAULT_CARRY_HOURS): BacktestResult {
  const { manifest, events, markets } = sample;
  const from = Date.parse(manifest.period.from);
  const to = Date.parse(manifest.period.to);
  const period: number[] = [];
  for (let ts = from; ts < to; ts += HOUR_MS) period.push(ts);

  const tokens = memberTokens(events, markets);
  const hours = tokenHours(sample.candles, markets, period, carryHours);
  const priced: Priced[] = [];
  for (const t of tokens) {
    const yes = hours.get(`${t.venue}|${t.market_id}|${t.yesToken}`) ?? [];
    const no = new Map((t.noToken ? (hours.get(`${t.venue}|${t.market_id}|${t.noToken}`) ?? []) : []).map((h) => [h.ts, h]));
    for (const y of yes) {
      const n = ONE_BOOK_VENUES.has(t.venue) ? { ts: y.ts, close: 1 - y.close, traded: y.traded } : no.get(y.ts);
      if (!n) continue;
      priced.push({
        event_id: t.event_id, venue: t.venue, market_id: t.market_id, ts: y.ts, yes: y.close, no: n.close,
        traded: y.traded && n.traded, fee_category: t.fee_category, fee_yes: NaN, fee_no: NaN,
      });
    }
  }
  addFees(priced, sample.fees, manifest);

  // Every two members of one event on different venues, hour by hour.
  // Only a true counts as alike: a null (a value the sample left out) does not.
  const alike = new Map(events.map((e) => [e.event_id, e.resolution_equal === true]));
  const byEventHour = new Map<string, Priced[]>();
  for (const p of priced) {
    const key = `${p.event_id}|${p.ts}`;
    if (!byEventHour.has(key)) byEventHour.set(key, []);
    byEventHour.get(key)!.push(p);
  }
  const groups = new Map<string, { i: Priced; j: Priced; gap: number; after: number }[]>();
  for (const members of byEventHour.values()) {
    for (const i of members) {
      for (const j of members) {
        if (i.venue === j.venue || !sortsFirst(i, j)) continue;
        const sIJ = i.yes + j.no;
        const sJI = j.yes + i.no;
        const row = {
          i, j,
          gap: 1 - Math.min(sIJ, sJI),
          after: 1 - Math.min(sIJ + i.fee_yes + j.fee_no, sJI + j.fee_yes + i.fee_no),
        };
        const key = `${i.event_id}|${i.market_id}|${j.market_id}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push(row);
      }
    }
  }

  const summaries: (LinkSummary & { alike: boolean })[] = [];
  for (const rows of groups.values()) {
    rows.sort((a, b) => a.i.ts - b.i.ts);
    const first = rows[0];
    const unknown = new Set<string>();
    if (rows.some((r) => Number.isNaN(r.i.fee_yes))) unknown.add(first.i.venue);
    if (rows.some((r) => Number.isNaN(r.j.fee_yes))) unknown.add(first.j.venue);
    const after = rows.map((r) => r.after);
    summaries.push({
      alike: alike.get(first.i.event_id) ?? false,
      event_id: first.i.event_id,
      venues: `${first.i.venue} / ${first.j.venue}`,
      hours: rows.length,
      carried_hours: rows.filter((r) => !(r.i.traded && r.j.traded)).length,
      median_gap: median(rows.map((r) => r.gap)),
      median_gap_after_fees: after.every((x) => !Number.isNaN(x)) ? median(after) : NaN,
      fee_unknown: [...unknown].sort().join(", "),
    });
  }
  const same = summaries.filter((s) => s.alike);
  const known = same.filter((s) => s.fee_unknown === "");
  const count = (rows: LinkSummary[], f: (s: LinkSummary) => number) => rows.reduce((a, s) => a + f(s), 0);
  return {
    date: manifest.date,
    periodFrom: manifest.period.from.slice(0, 10),
    periodTo: manifest.period.to.slice(0, 10),
    events: events.length,
    resolvingAlike: events.filter((e) => e.resolution_equal === true).length,
    links: same.length,
    linkHours: count(same, (s) => s.hours),
    carriedLinkHours: count(same, (s) => s.carried_hours),
    linksEveryFeeKnown: known.length,
    linksFeeUnknown: same.length - known.length,
    medianGap: known.length ? median(known.map((s) => s.median_gap)) : null,
    medianGapAfterFees: known.length ? median(known.map((s) => s.median_gap_after_fees)) : null,
    byLink: same.map(({ alike: _alike, ...s }) => s),
  };
}

function countLinks(n: number): string {
  return n === 1 ? `${n} link` : `${n} links`;
}

// The result as the lines the action and the example print.
export function formatReport(r: BacktestResult): string {
  const lines = [
    `skewtape sample ${r.date} (static, dated): ${r.periodFrom} to ${r.periodTo}`,
    `matched events read: ${r.events}; resolving alike: ${r.resolvingAlike}`,
    `links resolving alike with common hours: ${r.links}; hours: ${r.linkHours} (${r.carriedLinkHours} with a carried price)`,
  ];
  if (r.medianGap === null || r.medianGapAfterFees === null) {
    lines.push("no link has every fee known in this sample");
  } else {
    lines.push(
      `across ${countLinks(r.linksEveryFeeKnown)} with every fee known: median gap ${r.medianGap.toFixed(4)} before fees, ` +
        `${r.medianGapAfterFees.toFixed(4)} after (${countLinks(r.linksFeeUnknown)} with a fee unknown, left out)`,
    );
  }
  return lines.join("\n");
}
