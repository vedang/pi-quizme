import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "vitest";

import {
  getQuizPromptCandidatePaths,
  loadQuizInstructions,
} from "../src/index";

const indexModuleUrl = new URL("../src/index.ts", import.meta.url).href;
const bundledPromptPath = join(
  dirname(dirname(fileURLToPath(indexModuleUrl))),
  "prompt.md",
);

test("getQuizPromptCandidatePaths prefers project, then global, then bundled prompt", () => {
  const cwd = "/tmp/project";
  const homeDir = "/tmp/home";

  assert.deepEqual(getQuizPromptCandidatePaths(cwd, homeDir, indexModuleUrl), [
    join(cwd, ".pi", "extensions", "quizme", "prompt.md"),
    join(homeDir, ".pi", "agent", "extensions", "quizme", "prompt.md"),
    bundledPromptPath,
  ]);
});

test("loadQuizInstructions falls back to the bundled package prompt", async () => {
  const cwd = mkdtempSync(join(tmpdir(), "quizme-project-"));
  const homeDir = mkdtempSync(join(tmpdir(), "quizme-home-"));

  const prompt = await loadQuizInstructions(cwd, homeDir, indexModuleUrl);
  assert.match(prompt, /You are a \*\*quizmaster\*\*/);
});

test("loadQuizInstructions prefers project override over global override", async () => {
  const cwd = mkdtempSync(join(tmpdir(), "quizme-project-"));
  const homeDir = mkdtempSync(join(tmpdir(), "quizme-home-"));
  const globalOverride = join(
    homeDir,
    ".pi",
    "agent",
    "extensions",
    "quizme",
    "prompt.md",
  );
  const projectOverride = join(cwd, ".pi", "extensions", "quizme", "prompt.md");

  mkdirSync(dirname(globalOverride), { recursive: true });
  mkdirSync(dirname(projectOverride), { recursive: true });
  writeFileSync(globalOverride, "global override\n");
  writeFileSync(projectOverride, "project override\n");

  const prompt = await loadQuizInstructions(cwd, homeDir, indexModuleUrl);
  assert.equal(prompt, "project override");
});
