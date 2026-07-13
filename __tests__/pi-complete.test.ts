import assert from "node:assert/strict";
import type {
  Api,
  AssistantMessage,
  Context,
  Model,
  SimpleStreamOptions,
} from "@earendil-works/pi-ai";
import { test } from "vitest";

import { completeWithResolvedAuth } from "../src/pi-complete";

const model = {
  provider: "cerebras",
  id: "zai-glm-4.7",
} as Model<Api>;

const context: Context = {
  messages: [
    {
      role: "user",
      content: [{ type: "text", text: "Create quiz" }],
      timestamp: 0,
    },
  ],
};

const response = {
  role: "assistant",
  content: [{ type: "text", text: "{}" }],
  api: "openai-completions",
  provider: "cerebras",
  model: "zai-glm-4.7",
  usage: {
    input: 1,
    output: 1,
    cacheRead: 0,
    cacheWrite: 0,
    totalTokens: 2,
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
  },
  stopReason: "stop",
  timestamp: 0,
} as AssistantMessage;

test("completeWithResolvedAuth forwards registry auth and thinking level", async () => {
  let capturedOptions: SimpleStreamOptions | undefined;

  const result = await completeWithResolvedAuth(model, context, {
    apiKey: "secret",
    headers: { authorization: "Bearer secret" },
    env: { CEREBRAS_REGION: "us-east-1" },
    thinkingLevel: "high",
    complete: async (_model, _context, options) => {
      capturedOptions = options;
      return response;
    },
  });

  assert.equal(result, response);
  assert.deepEqual(capturedOptions, {
    apiKey: "secret",
    headers: { authorization: "Bearer secret" },
    env: { CEREBRAS_REGION: "us-east-1" },
    signal: undefined,
    reasoning: "high",
  });
});

test("completeWithResolvedAuth disables reasoning when thinking is off", async () => {
  let capturedOptions: SimpleStreamOptions | undefined;

  await completeWithResolvedAuth(model, context, {
    thinkingLevel: "off",
    complete: async (_model, _context, options) => {
      capturedOptions = options;
      return response;
    },
  });

  assert.deepEqual(capturedOptions, {
    apiKey: undefined,
    headers: undefined,
    env: undefined,
    signal: undefined,
    reasoning: undefined,
  });
});
