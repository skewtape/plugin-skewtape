// Made with skewtape (https://skewtape.com): prediction-market data for builders.

import type {
  Action,
  ActionExample,
  ActionParameter,
  ActionParameterSchema,
  ActionResult,
  IAgentRuntime,
  Memory,
} from "@elizaos/core";
import { AuthenticationError, ForbiddenPlanError, type ListOptions, type Paginated, type Skewtape } from "skewtape";
import { clientFor, factsFor, hasKey } from "../client";
import { failure, InputError } from "../errors";
import { plain } from "../format";
import { Params } from "../params";

export interface RunContext {
  sk: Skewtape;
  params: Params;
  runtime: IAgentRuntime;
}

export interface Answer {
  text: string;
  data: unknown;
}

export interface ToolDef {
  // The action's name, SKEWTAPE_ and the LangChain tool's name upper cased.
  name: string;
  similes: string[];
  description: string;
  // Words in a message that make the action worth offering.
  asks: RegExp;
  parameters?: ActionParameter[];
  run: (ctx: RunContext) => Promise<Answer>;
  example: { user: string; agent: string };
}

// A parameter for the planner to fill.
export function param(
  name: string,
  description: string,
  schema: ActionParameterSchema,
  required = false,
): ActionParameter {
  return { name, description, schema, required };
}

// One action on the agent's own key. It is offered when a key is set and the message asks for it; its handler
// reads the planner's parameters, calls the API, and answers with text for the agent and the rows as data.
// Every error becomes a sentence the agent can act on (errors.ts), never a stack.
export function skewtapeAction(def: ToolDef): Action {
  const examples: ActionExample[][] = [
    [
      { name: "{{user1}}", content: { text: def.example.user } },
      { name: "{{agent}}", content: { text: def.example.agent, actions: [def.name] } },
    ],
  ];
  return {
    name: def.name,
    similes: def.similes,
    description: def.description,
    parameters: def.parameters ?? [],
    examples,
    validate: async (runtime: IAgentRuntime, message: Memory): Promise<boolean> =>
      hasKey(runtime) && def.asks.test(message?.content?.text ?? ""),
    handler: async (runtime, _message, _state, options): Promise<ActionResult> => {
      try {
        const errors = (options as { parameterErrors?: unknown } | undefined)?.parameterErrors;
        if (Array.isArray(errors) && errors.length > 0) throw new InputError(errors.map(String).join("; "));
        const params = new Params((options as { parameters?: unknown } | undefined)?.parameters);
        const sk = clientFor(runtime);
        const answer = await def.run({ sk, params, runtime });
        return { success: true, text: answer.text, data: plain(answer.data) as ActionResult["data"] };
      } catch (error) {
        const facts = factsFor(runtime);
        if (error instanceof ForbiddenPlanError && error.plan) facts.refusedFor = error.plan;
        if (error instanceof AuthenticationError) facts.keyRefused = true;
        return failure(error);
      }
    },
  };
}

// The first n rows of a list, and whether more exist: it asks for one row more than it shows.
export async function firstRows<T>(
  list: (options: ListOptions) => Paginated<T>,
  n: number,
): Promise<{ rows: T[]; more: boolean }> {
  const rows = await list({ limit: n + 1, pageSize: n + 1 }).toArray();
  return { rows: rows.slice(0, n), more: rows.length > n };
}
