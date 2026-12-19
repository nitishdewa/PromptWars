import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

function loadTsModule(relPath) {
  const fullPath = path.join(rootDir, relPath);
  const source = fs.readFileSync(fullPath, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  });
  const encoded = Buffer.from(outputText, "utf8").toString("base64");
  return import(`data:text/javascript;base64,${encoded}`);
}

const parsers = await loadTsModule("src/lib/parsers.ts");
const apiMod = await loadTsModule("src/lib/api.ts");

test("detectFileFormat detects csv, json, and defaults to txt", () => {
  assert.equal(parsers.detectFileFormat("calendar_2026.CSV"), "csv");
  assert.equal(parsers.detectFileFormat("team_retros.json"), "json");
  assert.equal(parsers.detectFileFormat("journal_notes.txt"), "txt");
  assert.equal(parsers.detectFileFormat("unknown"), "txt");
});

test("detectSourceType maps common filenames accurately", () => {
  assert.equal(parsers.detectSourceType("meeting_calendar.csv", "csv"), "calendar");
  assert.equal(parsers.detectSourceType("q3_retro.json", "json"), "retro");
  assert.equal(parsers.detectSourceType("sprint_log.txt", "txt"), "project_log");
  assert.equal(parsers.detectSourceType("expenses.csv", "csv"), "csv");
  assert.equal(parsers.detectSourceType("notes.txt", "txt"), "journal");
});

test("planToMarkdown formats constraint, quarters, stop-doing, and signals", () => {
  const md = parsers.planToMarkdown({
    theme: "Protect Deep Work",
    realisticConstraint: "Fixed Q3 onboarding load",
    quarters: [
      {
        quarter: "Q1",
        focus: "Reduce meeting creep",
        actions: ["Block 9am-12pm daily"],
        groundedIn: "Mar had 84 meeting hours",
      },
    ],
    stopDoing: ["Unscheduled syncs"],
    earlyWarningSignals: [">55 meeting hours/month"],
  });

  assert.match(md, /# Year-Ahead Plan: Protect Deep Work/);
  assert.match(md, /> \*\*Realistic Constraint:\*\* Fixed Q3 onboarding load/);
  assert.match(md, /## Q1: Reduce meeting creep/);
  assert.match(md, /- Block 9am-12pm daily/);
  assert.match(md, /\*Grounded in: Mar had 84 meeting hours\*/);
  assert.match(md, /## Stop Doing/);
  assert.match(md, /## Early-Warning Signals/);
});

test("api client attaches auth and optional Gemini headers and handles 204", async () => {
  const originalFetch = globalThis.fetch;
  let capturedHeaders;
  let capturedUrl;

  globalThis.fetch = async (url, init) => {
    capturedUrl = String(url);
    capturedHeaders = new Headers(init?.headers);
    return new Response(null, { status: 204 });
  };

  try {
    await apiMod.api.deleteArtifact("jwt-token-1", "abc/def");
    assert.ok(capturedUrl.endsWith("/api/artifacts/abc%2Fdef"));
    assert.equal(capturedHeaders.get("Authorization"), "Bearer jwt-token-1");

    globalThis.fetch = async (url, init) => {
      capturedUrl = String(url);
      capturedHeaders = new Headers(init?.headers);
      return new Response(
        JSON.stringify({
          snapshotId: "s1",
          analysis: {},
          coverage: { monthCounts: {}, strongMonths: [], thinMonths: [], missingMonths: [] },
          flags: {},
          updatedAt: "",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    await apiMod.api.runAnalysis("jwt-token-2", "AIzaTempKey");
    assert.equal(capturedHeaders.get("Authorization"), "Bearer jwt-token-2");
    assert.equal(capturedHeaders.get("X-Gemini-Api-Key"), "AIzaTempKey");
    assert.equal(capturedHeaders.get("Content-Type"), "application/json");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("api client surfaces ApiError code and status from backend errors", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({ code: "GEMINI_API_KEY_MISSING", error: "Missing key" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );

  try {
    await assert.rejects(
      () => apiMod.api.runAnalysis("jwt-token"),
      (err) => {
        assert.ok(err instanceof apiMod.ApiError);
        assert.equal(err.status, 400);
        assert.equal(err.code, "GEMINI_API_KEY_MISSING");
        assert.equal(err.message, "Missing key");
        return true;
      }
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
