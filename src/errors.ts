// Made with skewtape (https://skewtape.com): prediction-market data for builders.

import type { ActionResult } from "@elizaos/core";
import {
  AuthenticationError,
  BacktestError,
  BlockedError,
  BookUnavailable,
  ConfigurationError,
  ForbiddenPlanError,
  InvalidQuoteInputError,
  InvalidRequestError,
  NotFoundError,
  QuotaExceededError,
  QuoteError,
  RateLimitError,
  RuleMismatchError,
  ServerError,
  SkewtapeError,
  VenueUnreachableError,
} from "skewtape";
import { NoKeyError, SETTINGS } from "./client";

// Signed download links are off for this agent (SKEWTAPE_ALLOW_DOWNLOAD_LINKS is not true).
export class DownloadLinksOffError extends Error {
  constructor() {
    super("signed download links are off for this agent");
    this.name = "DownloadLinksOffError";
  }
}

// An input the action refuses before any call: a parameter missing, of the wrong type or out of range.
export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InputError";
  }
}

// An error as the agent can act on it. The codes and sentences are the skewtape toolkit's, as
// langchain-skewtape answers them (eng5's toolkit spec), so every framework says the same: text is
// "error <code>: <sentence>", and the fields the API gave come along.
export interface Explained {
  code: string;
  text: string;
  plan?: string;
  upgradeUrl?: string;
  retryAfter?: number;
  resetsAt?: string;
  blockReasonCode?: string;
  requestId?: string;
  docsUrl?: string;
}

// One line of the error's own message: never its stack, never longer than 300 characters.
function said(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const line = message.split("\n")[0].trim();
  return line.length > 300 ? `${line.slice(0, 297)}...` : line;
}

function answer(code: string, sentence: string, error: unknown, extra: Partial<Explained> = {}): Explained {
  const fields: Partial<Explained> = {};
  if (error instanceof SkewtapeError) {
    if (error.requestId) fields.requestId = error.requestId;
    if (error.docsUrl) fields.docsUrl = error.docsUrl;
  }
  return { code, text: `error ${code}: ${sentence}`, ...fields, ...extra };
}

export function explain(error: unknown): Explained {
  const message = said(error);
  if (error instanceof NoKeyError) {
    return answer(
      "unauthorized",
      `no API key; set ${SETTINGS.apiKey} in the character's secrets (keys are made at https://dashboard.skewtape.com). The sample backtest needs none.`,
      error,
    );
  }
  if (error instanceof DownloadLinksOffError) {
    return answer(
      "download_links_off",
      "signed download links are off for this agent. A link works for anyone who holds it until it ends, so a link " +
        "posted in a public channel would let anyone fetch the paid files. For an agent that talks only to the key's " +
        `owner, set ${SETTINGS.allowDownloadLinks}=true in the character's settings to turn them on. ` +
        "SKEWTAPE_LIST_BUNDLES still lists the bundles and their files.",
      error,
    );
  }
  if (error instanceof AuthenticationError) {
    return answer("unauthorized", `the API key was refused (${message}); check ${SETTINGS.apiKey}`, error);
  }
  if (error instanceof ForbiddenPlanError) {
    const { plan, upgradeUrl } = error;
    return answer(
      "plan_required",
      `this needs the ${plan ?? "another"} plan (${message})${upgradeUrl ? `; upgrade at ${upgradeUrl}` : ""}`,
      error,
      { ...(plan ? { plan } : {}), ...(upgradeUrl ? { upgradeUrl } : {}) },
    );
  }
  if (error instanceof BlockedError) {
    const reason = error.blockReasonCode;
    return answer("blocked", `skewtape does not serve this data here (${reason ?? "blocked"}): ${message}`, error, {
      ...(reason ? { blockReasonCode: reason } : {}),
    });
  }
  if (error instanceof QuotaExceededError) {
    const { resetsAt, upgradeUrl } = error;
    return answer(
      "quota_exceeded",
      `the plan's monthly quota is used up until ${resetsAt ?? "the first of next month"}${upgradeUrl ? `; upgrade at ${upgradeUrl}` : ""}`,
      error,
      { ...(resetsAt ? { resetsAt } : {}), ...(upgradeUrl ? { upgradeUrl } : {}) },
    );
  }
  if (error instanceof RateLimitError) {
    const wait = error.retryAfter ?? 1;
    return answer("rate_limited", `too many requests; retry after ${wait} s`, error, { retryAfter: wait });
  }
  if (error instanceof NotFoundError) return answer("not_found", message, error);
  if (error instanceof RuleMismatchError) {
    return answer("rule_mismatch", `${message}; pass allow_rule_mismatch=true to quote anyway`, error);
  }
  if (error instanceof VenueUnreachableError || error instanceof BookUnavailable) {
    return answer("venue_unreachable", message, error);
  }
  if (
    error instanceof InputError ||
    error instanceof InvalidRequestError ||
    error instanceof InvalidQuoteInputError ||
    error instanceof ConfigurationError
  ) {
    return answer("invalid_input", message, error);
  }
  if (error instanceof BacktestError) {
    return { ...answer("backtest_error", message, error), text: `error backtest_error (${error.code ?? "backtest"}): ${message}` };
  }
  if (error instanceof ServerError) {
    return answer("server_error", `skewtape could not answer (request ${error.requestId ?? "unknown"}); try again later`, error);
  }
  if (error instanceof QuoteError) return answer("quote_error", message, error);
  if (error instanceof SkewtapeError) return answer(error.code ?? "skewtape_error", message, error);
  const type = error instanceof Error ? error.name : typeof error;
  return { code: "error", text: `error: ${type}: ${message}` };
}

// A failed action's result: the sentence for the agent, and the error's fields as data. No stack.
export function failure(error: unknown): ActionResult {
  const explained = explain(error);
  return { success: false, text: explained.text, data: { error: explained } };
}
