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
  RateLimitError,
  RuleMismatchError,
  ServerError,
  SkewtapeError,
  VenueUnreachableError,
} from "skewtape";
import { NoKeyError, SETTINGS } from "./client";

// What went wrong, in a word the agent can act on.
export type ErrorKind =
  | "no_key"
  | "auth"
  | "plan"
  | "geoblock"
  | "rate_limit"
  | "quota"
  | "invalid_input"
  | "not_found"
  | "venue"
  | "server"
  | "unexpected";

// An input the action refuses before any call: a parameter missing, of the wrong type or out of range.
export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InputError";
  }
}

export interface Explained {
  kind: ErrorKind;
  text: string;
  code?: string;
  plan?: string;
  upgradeUrl?: string;
  retryAfter?: number;
  resetsAt?: string;
  requestId?: string;
  docsUrl?: string;
}

const DASHBOARD = "https://dashboard.skewtape.com";

// One line of the error's own message: never its stack, never longer than 300 characters.
function said(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const line = message.split("\n")[0].trim();
  return line.length > 300 ? `${line.slice(0, 297)}...` : line;
}

// An error as the agent can act on it: its kind, a sentence saying what to do, and the fields the API gave.
export function explain(error: unknown): Explained {
  const message = said(error);
  const fields =
    error instanceof SkewtapeError
      ? {
          ...(error.code ? { code: error.code } : {}),
          ...(error.requestId ? { requestId: error.requestId } : {}),
          ...(error.docsUrl ? { docsUrl: error.docsUrl } : {}),
        }
      : {};
  if (error instanceof NoKeyError) {
    return {
      kind: "no_key",
      text: `No skewtape API key is set. Put the key in the character's secrets as ${SETTINGS.apiKey}; keys are made at ${DASHBOARD}. The sample backtest works without one.`,
    };
  }
  if (error instanceof AuthenticationError) {
    return {
      kind: "auth",
      text: `skewtape refused the API key: check ${SETTINGS.apiKey} in the character's secrets. A mistyped or revoked key is refused. (${message})`,
      ...fields,
    };
  }
  if (error instanceof ForbiddenPlanError) {
    const plan = error.plan;
    const upgrade = error.upgradeUrl;
    return {
      kind: "plan",
      text:
        `Not on this key's plan: ${message}.` +
        (plan ? ` It needs the ${plan} plan.` : "") +
        (upgrade ? ` Upgrade at ${upgrade}.` : ` Plans are at ${DASHBOARD}.`),
      ...fields,
      ...(plan ? { plan } : {}),
      ...(upgrade ? { upgradeUrl: upgrade } : {}),
    };
  }
  if (error instanceof BlockedError) {
    return {
      kind: "geoblock",
      text: `Not served for this request's place (${error.blockReasonCode ?? error.code ?? "blocked"}): ${message}. Other venues and markets may still be served.`,
      ...fields,
    };
  }
  if (error instanceof RateLimitError) {
    const wait = error.retryAfter;
    return {
      kind: "rate_limit",
      text: `skewtape's rate limit was reached: ask again${wait !== undefined ? ` in ${wait} seconds` : " shortly"}.`,
      ...fields,
      ...(wait !== undefined ? { retryAfter: wait } : {}),
    };
  }
  if (error instanceof QuotaExceededError) {
    return {
      kind: "quota",
      text: `This account's monthly call quota is used${error.resetsAt ? `; it resets at ${error.resetsAt}` : ""}. A higher plan has more calls: ${error.upgradeUrl ?? DASHBOARD}.`,
      ...fields,
      ...(error.resetsAt ? { resetsAt: error.resetsAt } : {}),
    };
  }
  if (error instanceof RuleMismatchError) {
    return {
      kind: "invalid_input",
      text: `The matched event's markets do not resolve alike: ${message}. Ask again with allow_rule_mismatch true to quote across them anyway.`,
      ...fields,
    };
  }
  if (
    error instanceof InputError ||
    error instanceof InvalidRequestError ||
    error instanceof InvalidQuoteInputError ||
    error instanceof BacktestError
  ) {
    return { kind: "invalid_input", text: `Invalid input: ${message}`, ...fields };
  }
  if (error instanceof NotFoundError) {
    return {
      kind: "not_found",
      text: `Not found: ${message}. On Free and History, matched events that resolved more than 30 days ago read as not found.`,
      ...fields,
    };
  }
  if (error instanceof VenueUnreachableError || error instanceof BookUnavailable) {
    return { kind: "venue", text: `A venue could not be read: ${message}. Ask again shortly.`, ...fields };
  }
  if (error instanceof ServerError) {
    return {
      kind: "server",
      text: `skewtape answered with a server error: ask again shortly.${error.requestId ? ` Request id ${error.requestId}.` : ""}`,
      ...fields,
    };
  }
  if (error instanceof ConfigurationError) {
    return { kind: "invalid_input", text: `The skewtape client is not set up for this: ${message}`, ...fields };
  }
  return { kind: "unexpected", text: `skewtape could not answer: ${message}`, ...fields };
}

// A failed action's result: the sentence for the agent, and the error's fields as data. No stack.
export function failure(error: unknown): ActionResult {
  const explained = explain(error);
  return { success: false, text: explained.text, data: { error: explained } };
}
