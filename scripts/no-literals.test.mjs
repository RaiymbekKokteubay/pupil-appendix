// Tests for scripts/no-literals.mjs. Run: node --test scripts/
// This file is outside the scanned roots, so it may contain the values it tests for.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { findLiterals, forbiddenValues, main, MIN_INT, ROOTS, scan } from "./no-literals.mjs";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");

// Shape of provenance.json's reproduction records, with the report's values.
const PROVENANCE = {
  reproduction: [
    { check: "candidate_windows", expected: 2295, computed: 2295, pass: true },
    { check: "retained_windows", expected: 775, computed: 775, pass: true },
    { check: "split_train", expected: 229, computed: 229, pass: true },
    { check: "split_validation", expected: 274, computed: 274, pass: true },
    { check: "split_test", expected: 272, computed: 272, pass: true },
    { check: "retained_participants", expected: 13, computed: 13, pass: true },
    { check: "test_participants", expected: 12, computed: 12, pass: true },
    { check: "rmse_ppca", expected: 105.103, computed: 105.102604, pass: true },
    { check: "rmse_masked_rank4", expected: 105.481, computed: 105.480978, pass: true },
    { check: "rmse_vae_seed_mean", expected: 146.089, computed: 146.088629, pass: true },
  ],
};
const F = forbiddenValues(PROVENANCE);
const flagged = (line) => findLiterals(line, F).length > 0;

test("forbidden values come from provenance records; small counts are skipped", () => {
  assert.deepEqual([...F.ints].sort((a, b) => a - b), [229, 272, 274, 775, 2295]);
  assert.ok(F.floats.has(105.103) && F.floats.has(105.102604));
  assert.ok(![...F.ints].some((v) => v < MIN_INT));
  assert.throws(() => forbiddenValues({}), /no reproduction records/);
  assert.throws(() => forbiddenValues({ reproduction: [{ check: "x", expected: null, computed: 1 }] }), /bad/);
});

test("full-precision RMSE values are caught (the old check missed these)", () => {
  for (const s of ["105.103", "105.481", "146.089", "105.102604", "146.088629"]) {
    assert.ok(flagged(`const v = ${s};`), s);
  }
});

test("rounded and truncated RMSE forms are caught", () => {
  for (const s of ["105.1", "105.10", "105.5", "105.48", "146.1", "146.09", "146.08", "146.0", "105.1026"]) {
    assert.ok(flagged(`x(${s})`), s);
  }
});

test("counts are caught plain, comma-grouped, inside arrays, with a decimal, and in strings", () => {
  for (const line of ["n = 2295", "`2,295 windows`", "[3,272]", "[0,229]", "775.0", "'274'", "w272"]) {
    assert.ok(flagged(line), line);
  }
});

test("unrelated numbers are not flagged", () => {
  for (const line of [
    "const n = 12; const m = 13;", // participant counts: below MIN_INT, deliberately skipped
    "x = 0.229", // fraction whose digits contain a count
    "padding: 2275px; width: 7750px; 22950;",
    "105 + 146", // integer part of an RMSE alone is too common to forbid
    "105.2", // neither the rounded nor the truncated form of any RMSE value
    "146.2",
    "1,000 shuffles",
    "#272727",
  ]) {
    assert.equal(flagged(line), false, line);
  }
});

test("hits report line numbers and tokens", () => {
  const hits = findLiterals("ok\nconst rmse = 105.103;\nfine", F);
  assert.deepEqual(hits.map((h) => [h.line, h.token]), [[2, "105.103"]]);
});

function fixture(files) {
  const dir = mkdtempSync(join(tmpdir(), "no-literals-"));
  for (const r of ROOTS) mkdirSync(join(dir, r), { recursive: true });
  mkdirSync(join(dir, "public/data"), { recursive: true });
  writeFileSync(join(dir, "public/data/provenance.json"), JSON.stringify(PROVENANCE));
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), text);
  }
  return dir;
}

function quiet(fn) {
  const { log, error } = console;
  console.log = console.error = () => {};
  try {
    return fn();
  } finally {
    Object.assign(console, { log, error });
  }
}

test("CLI fails on a typed value in any scanned file type, passes on a clean tree", () => {
  for (const rel of ["components/sections/X.tsx", "lib/a.ts", "app/globals.css", "lib/b.mjs"]) {
    const dir = fixture({ [rel]: "export const rmse = 105.103;\n" });
    try {
      assert.equal(quiet(() => main(dir)), 1, rel);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  const clean = fixture({ "components/ok.tsx": "export const n = data.summary.retained_windows;\n" });
  try {
    assert.equal(quiet(() => main(clean)), 0);
  } finally {
    rmSync(clean, { recursive: true, force: true });
  }
});

test("a missing source root is an error, not a silent pass", () => {
  const dir = fixture({});
  rmSync(join(dir, "lib"), { recursive: true });
  try {
    assert.throws(() => scan(dir, F), /missing source root/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the real site source passes against the real provenance.json", () => {
  const provenance = JSON.parse(readFileSync(join(REPO, "public/data/provenance.json"), "utf8"));
  assert.deepEqual(scan(REPO, forbiddenValues(provenance)), []);
});
