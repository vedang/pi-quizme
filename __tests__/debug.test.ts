import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Api, Model } from "@earendil-works/pi-ai";
import { test } from "vitest";

import { createQuizmeDebugLogger } from "../src/debug";
import { QUIZME_MODEL, getQuizmeModelInfo } from "../src/model";

const DEBUG_ENV = "PI_QUIZME_DEBUG";

async function withEnv(
  key: string,
  value: string | undefined,
  action: () => Promise<void>,
): Promise<void> {
  const previous = process.env[key];
  if (value === undefined) {
    delete process.env[key];
  } else {
    process.env[key] = value;
  }

  try {
    await action();
  } finally {
    if (previous === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = previous;
    }
  }
}

function createModel(provider: string, id: string): Model<Api> {
  return { provider, id } as Model<Api>;
}

function parseModelSpec(spec: string): { provider: string; id: string } {
  const [provider, ...rest] = spec.split("/");
  return { provider, id: rest.join("/") };
}

const okAuth = (
  apiKey: string,
  headers?: Record<string, string>,
  env?: Record<string, string>,
) => ({
  ok: true,
  apiKey,
  ...(headers ? { headers } : {}),
  ...(env ? { env } : {}),
});

const okHeadersOnly = (headers: Record<string, string>) => ({
  ok: true,
  headers,
});

test("createQuizmeDebugLogger is disabled by default", async () => {
  const baseDir = await mkdtemp(join(tmpdir(), "quizme-debug-"));

  try {
    await withEnv(DEBUG_ENV, undefined, async () => {
      const logger = createQuizmeDebugLogger({
        baseDir,
        identifier: "unit-test",
      });

      await logger.log({ step: "start" });

      await assert.rejects(stat(logger.filePath), { code: "ENOENT" });
    });
  } finally {
    await rm(baseDir, { recursive: true, force: true });
  }
});

test("createQuizmeDebugLogger can be enabled via environment variable", async () => {
  const baseDir = await mkdtemp(join(tmpdir(), "quizme-debug-"));

  try {
    await withEnv(DEBUG_ENV, "1", async () => {
      const logger = createQuizmeDebugLogger({
        baseDir,
        identifier: "unit-test",
      });

      await logger.log({ step: "start", value: 1 });

      const contents = await readFile(logger.filePath, "utf8");
      const data = JSON.parse(contents) as Record<string, unknown>;

      assert.equal(data.step, "start");
      assert.equal(data.value, 1);
    });
  } finally {
    await rm(baseDir, { recursive: true, force: true });
  }
});

test("createQuizmeDebugLogger writes merged snapshots", async () => {
  const baseDir = await mkdtemp(join(tmpdir(), "quizme-debug-"));
  const logger = createQuizmeDebugLogger({
    baseDir,
    identifier: "unit-test",
    enabled: true,
  });

  await logger.log({ step: "start", value: 1 });
  await logger.log({ step: "next", extra: "ok" });

  const contents = await readFile(logger.filePath, "utf8");
  const data = JSON.parse(contents) as Record<string, unknown>;

  assert.equal(data.step, "next");
  assert.equal(data.value, 1);
  assert.equal(data.extra, "ok");

  await rm(baseDir, { recursive: true, force: true });
});

test("getQuizmeModelInfo returns the quizme model when key exists", async () => {
  const { provider, id } = parseModelSpec(QUIZME_MODEL);
  const quizModel = createModel(provider, id);
  const activeModel = createModel("openai", "gpt-test");

  const modelInfo = await getQuizmeModelInfo(
    {
      find(lookupProvider: string, lookupId: string) {
        assert.equal(lookupProvider, provider);
        assert.equal(lookupId, id);
        return quizModel;
      },
      async getApiKeyAndHeaders(model: Model<Api>) {
        return model === quizModel
          ? okAuth(
              "quiz-key",
              { test: "header" },
              { CEREBRAS_REGION: "us-east-1" },
            )
          : { ok: false };
      },
    },
    activeModel,
  );

  assert.deepEqual(modelInfo, {
    model: quizModel,
    apiKey: "quiz-key",
    headers: { test: "header" },
    env: { CEREBRAS_REGION: "us-east-1" },
  });
});

test("getQuizmeModelInfo falls back to active model when quiz key missing", async () => {
  const { provider, id } = parseModelSpec(QUIZME_MODEL);
  const quizModel = createModel(provider, id);
  const activeModel = createModel("openai", "gpt-test");

  const modelInfo = await getQuizmeModelInfo(
    {
      find() {
        return quizModel;
      },
      async getApiKeyAndHeaders(model: Model<Api>) {
        return model === activeModel
          ? okAuth(
              "active-key",
              { source: "active" },
              { OPENAI_ORG_ID: "org-test" },
            )
          : { ok: false };
      },
    },
    activeModel,
  );

  assert.deepEqual(modelInfo, {
    model: activeModel,
    apiKey: "active-key",
    headers: { source: "active" },
    env: { OPENAI_ORG_ID: "org-test" },
  });
});

test("getQuizmeModelInfo falls back when quiz model is unavailable", async () => {
  const activeModel = createModel("openai", "gpt-test");

  const modelInfo = await getQuizmeModelInfo(
    {
      find() {
        return undefined;
      },
      async getApiKeyAndHeaders(model: Model<Api>) {
        return model === activeModel ? okAuth("active-key") : { ok: false };
      },
    },
    activeModel,
  );

  assert.deepEqual(modelInfo, { model: activeModel, apiKey: "active-key" });
});

test("getQuizmeModelInfo accepts headers-only auth from current modelRegistry", async () => {
  const { provider, id } = parseModelSpec(QUIZME_MODEL);
  const quizModel = createModel(provider, id);
  const activeModel = createModel("openai", "gpt-test");

  const modelInfo = await getQuizmeModelInfo(
    {
      find() {
        return quizModel;
      },
      async getApiKeyAndHeaders(model: Model<Api>) {
        return model === quizModel
          ? okHeadersOnly({ authorization: "Bearer token" })
          : { ok: false };
      },
    },
    activeModel,
  );

  assert.deepEqual(modelInfo, {
    model: quizModel,
    headers: { authorization: "Bearer token" },
  });
});

test("getQuizmeModelInfo returns undefined when no keys available", async () => {
  const { provider, id } = parseModelSpec(QUIZME_MODEL);
  const quizModel = createModel(provider, id);
  const activeModel = createModel("openai", "gpt-test");

  const modelInfo = await getQuizmeModelInfo(
    {
      find() {
        return quizModel;
      },
      async getApiKeyAndHeaders() {
        return { ok: false };
      },
    },
    activeModel,
  );

  assert.equal(modelInfo, undefined);
});
