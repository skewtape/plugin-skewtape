// Made with skewtape (https://skewtape.com): prediction-market data for builders.

import { InputError } from "./errors";

// An action's parameters as the planner extracted them, read with their type checked. A model may write a
// number or a flag as text, so "10" and "true" are read as 10 and true; anything else of the wrong type is an
// InputError naming the parameter.
export class Params {
  private readonly raw: Record<string, unknown>;

  constructor(raw: unknown) {
    this.raw = raw !== null && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  }

  private value(name: string): unknown {
    const value = this.raw[name];
    return value === null || value === "" ? undefined : value;
  }

  // The value as the planner gave it, for a shape the other readers do not cover.
  given(name: string): unknown {
    return this.value(name);
  }

  str(name: string): string | undefined {
    const value = this.value(name);
    if (value === undefined) return undefined;
    if (typeof value === "string") return value.trim() || undefined;
    if (typeof value === "number") return String(value);
    throw new InputError(`${name} must be text`);
  }

  need(name: string): string {
    const value = this.str(name);
    if (value === undefined) throw new InputError(`${name} is required`);
    return value;
  }

  list(name: string): string[] | undefined {
    const value = this.value(name);
    if (value === undefined) return undefined;
    const items = Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : undefined;
    if (items === undefined || items.some((item) => typeof item !== "string")) {
      throw new InputError(`${name} must be a list of text`);
    }
    const out = (items as string[]).map((item) => item.trim()).filter((item) => item !== "");
    return out.length > 0 ? out : undefined;
  }

  num(name: string, min: number, max: number): number | undefined {
    const value = this.value(name);
    if (value === undefined) return undefined;
    const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
    if (!Number.isFinite(n)) throw new InputError(`${name} must be a number`);
    if (n < min || n > max) throw new InputError(`${name} must be from ${min} to ${max}`);
    return n;
  }

  needNum(name: string, min: number, max: number): number {
    const value = this.num(name, min, max);
    if (value === undefined) throw new InputError(`${name} is required`);
    return value;
  }

  bool(name: string): boolean | undefined {
    const value = this.value(name);
    if (value === undefined) return undefined;
    if (typeof value === "boolean") return value;
    if (value === "true") return true;
    if (value === "false") return false;
    throw new InputError(`${name} must be true or false`);
  }

  oneOf<T extends string>(name: string, allowed: readonly T[]): T | undefined {
    const value = this.str(name);
    if (value === undefined) return undefined;
    if (!(allowed as readonly string[]).includes(value)) {
      throw new InputError(`${name} must be one of ${allowed.join(", ")}`);
    }
    return value as T;
  }

  needOneOf<T extends string>(name: string, allowed: readonly T[]): T {
    const value = this.oneOf(name, allowed);
    if (value === undefined) throw new InputError(`${name} is required: one of ${allowed.join(", ")}`);
    return value;
  }

  // A time as ISO 8601: a date (2026-11-02, read as its midnight UTC) or a date and time with its zone
  // (2026-11-02T14:00:00Z). It is passed on as a full time, as the API and the SDK's backtest read it.
  time(name: string): string | undefined {
    const value = this.str(name);
    if (value === undefined) return undefined;
    if (!/^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2}))?$/.test(value) || Number.isNaN(Date.parse(value))) {
      throw new InputError(`${name} must be an ISO 8601 date or time, such as 2026-11-02 or 2026-11-02T14:00:00Z`);
    }
    return value.length === 10 ? `${value}T00:00:00Z` : value.replace(" ", "T");
  }

  needTime(name: string): string {
    const value = this.time(name);
    if (value === undefined) throw new InputError(`${name} is required`);
    return value;
  }

  // How many rows to return: the asked number within 1 and the action's cap, else its small default.
  limit(fallback: number, cap: number): number {
    const asked = this.num("limit", 1, 1_000_000);
    return asked === undefined ? fallback : Math.min(Math.floor(asked), cap);
  }

  objects(name: string): Record<string, unknown>[] | undefined {
    let value = this.value(name);
    if (value === undefined) return undefined;
    if (typeof value === "string") {
      try {
        value = JSON.parse(value);
      } catch {
        throw new InputError(`${name} must be a list of objects`);
      }
    }
    if (!Array.isArray(value) || value.some((item) => item === null || typeof item !== "object" || Array.isArray(item))) {
      throw new InputError(`${name} must be a list of objects`);
    }
    return value as Record<string, unknown>[];
  }
}
