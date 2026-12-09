// Made with skewtape (https://skewtape.com): prediction-market data for builders.

// The rows the actions read, typed from skewtape's OpenAPI document (the fields used here only). The skewtape
// SDK 0.1.13 declares its row types from a generated schema file its package does not ship, so TypeScript reads
// them as any; these keep the actions checked until it does.

export interface VenueRow {
  key: string;
  beta: boolean;
  flags: string[];
  rights: { kind: string; rights: string; history_from?: string | null }[];
  coverage?: { coverage_percent: number | null } | null;
}

export interface MarketRow {
  venue: string;
  market_id: string;
  status: string;
  question?: string | null;
  slug?: string | null;
  category?: string | null;
  fee_category?: string | null;
  venue_event_id?: string | null;
  open_at?: string | null;
  close_at?: string | null;
  first_seen_at: string;
  rules_text?: string | null;
  blocked: boolean;
  outcomes: { label: string; token_id: string }[];
}

export interface MemberRow {
  venue: string;
  market_id: string;
  status: string;
  blocked: boolean;
  pairwise_confidence: number;
  side_yes_label?: string | null;
}

export interface MatchedEventRow {
  event_id: string;
  status: string;
  question_canonical: string;
  confidence: number;
  resolution_equal: boolean;
  resolves_at?: string | null;
  rule_note?: string | null;
  members: MemberRow[];
}

export interface FillRow {
  ts: string;
  venue: string;
  market_id: string;
  side: string;
  leg: string;
  price: string;
  size_raw: string | number;
  decimals: number;
}

export interface CandleRow {
  ts: string;
  venue: string;
  market_id: string;
  open: string;
  high: string;
  low: string;
  close: string;
  volume: string;
  trades: number;
}

export interface ResolutionRow {
  venue: string;
  market_id: string;
  event_type: string;
  outcome?: string | null;
  resolved_at?: string | null;
  created_at: string;
  is_current: boolean;
}

export interface FeeRow {
  venue: string;
  category: string;
  formula: string;
  taker_params: unknown;
  effective_from: string;
  effective_to?: string | null;
}

export interface BundleRow {
  id: string;
  name: string;
  description: string;
  files: { path: string; bytes: number }[];
}

export interface DownloadRow {
  url: string;
  expires_at: string;
}
