// Fail if report values were typed into site source instead of read from extracted JSON.
//
// The forbidden values are not listed here: they are read from public/data/provenance.json,
// whose "reproduction" records hold each report value (expected) and its recomputation
// (computed), both written by extract/extract.py. Every number token in the scanned source
// is then compared at its own precision, so "105.1", "105.10", "105.103" and "105.1026"
// are all caught for 105.102604, and "2295", "2,295" and "775.0" for the counts.
//
// Counts below MIN_INT (the participant counts 12 and 13) are not checked: such small
// integers are everywhere in UI code (font sizes, margins, tick counts) and would only
// produce false alarms.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOTS = ["app", "components", "lib"];
export const MIN_INT = 100;
const SOURCE_EXT = /\.(m?[jt]sx?|css)$/;

// A number token: plain digits or comma-grouped thousands, optional decimal part.
// Not preceded by a digit or "." (so the tail of "0.229" is not a separate token).
const TOKEN = /(?<![\d.])(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?(?!\d)/g;

/** Forbidden integers and floats from provenance.json's reproduction records. */
export function forbiddenValues(provenance) {
  const recs = provenance?.reproduction;
  if (!Array.isArray(recs) || recs.length === 0) throw new Error("provenance.json has no reproduction records");
  const ints = new Set();
  const floats = new Set();
  for (const r of recs) {
    for (const v of [r.expected, r.computed]) {
      if (typeof v !== "number" || !Number.isFinite(v)) throw new Error(`bad reproduction value for ${r.check}`);
      if (Number.isInteger(r.expected)) {
        if (v >= MIN_INT) ints.add(v);
      } else {
        floats.add(v);
      }
    }
  }
  return { ints, floats };
}

/** Values a token could stand for: the whole token, and each comma part (so "[3,272]" is caught). */
function tokenReadings(intPart, frac) {
  const decimals = frac ? frac.length : 0;
  const readings = [{ value: Number(intPart.replace(/,/g, "") + (frac ? `.${frac}` : "")), decimals }];
  if (intPart.includes(",")) {
    const parts = intPart.split(",");
    parts.forEach((p, i) => {
      const last = i === parts.length - 1;
      readings.push({ value: Number(p + (last && frac ? `.${frac}` : "")), decimals: last ? decimals : 0 });
    });
  }
  return readings;
}

/** f cut (not rounded) to `decimals` places, via its decimal string to avoid binary rounding. */
function truncate(f, decimals) {
  const [i, frac = ""] = String(f).split(".");
  return Number(`${i}.${frac.slice(0, decimals).padEnd(decimals, "0")}`);
}

/** Does a token match a forbidden value? Floats match when they agree to the token's own precision. */
export function tokenMatches(intPart, frac, forbidden) {
  for (const { value, decimals } of tokenReadings(intPart, frac)) {
    if (Number.isInteger(value) && forbidden.ints.has(value)) return true;
    if (decimals >= 1) {
      // Match the value rounded or truncated to the token's number of decimals.
      for (const f of forbidden.floats) {
        if (value === Number(f.toFixed(decimals)) || value === truncate(f, decimals)) return true;
      }
    }
  }
  return false;
}

/** All forbidden tokens in a text: [{line, token, text}]. */
export function findLiterals(text, forbidden) {
  const hits = [];
  text.split("\n").forEach((line, i) => {
    for (const m of line.matchAll(TOKEN)) {
      if (tokenMatches(m[1], m[2], forbidden)) hits.push({ line: i + 1, token: m[0], text: line.trim() });
    }
  });
  return hits;
}

/** Scan source files under the given roots (relative to baseDir). A missing root is an error. */
export function scan(baseDir, forbidden, roots = ROOTS) {
  const hits = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (SOURCE_EXT.test(name)) {
        for (const h of findLiterals(readFileSync(p, "utf8"), forbidden)) hits.push({ file: p, ...h });
      }
    }
  };
  for (const root of roots) {
    const dir = join(baseDir, root);
    if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) throw new Error(`missing source root ${dir}`);
    walk(dir);
  }
  return hits;
}

/** Run the check in baseDir; returns the exit code. */
export function main(baseDir = process.cwd()) {
  const provenance = JSON.parse(readFileSync(join(baseDir, "public/data/provenance.json"), "utf8"));
  const forbidden = forbiddenValues(provenance);
  const hits = scan(baseDir, forbidden);
  if (hits.length) {
    console.error(
      "[no-literals] FAILED: report values typed into source\n  " +
        hits.map((h) => `${h.file}:${h.line}: "${h.token}" in: ${h.text}`).join("\n  "),
    );
    return 1;
  }
  console.log(
    `[no-literals] ok: no report values in ${ROOTS.join(", ")} ` +
      `(${forbidden.ints.size} counts, ${forbidden.floats.size} RMSE values from provenance.json)`,
  );
  return 0;
}

if (resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) {
  try {
    process.exit(main());
  } catch (e) {
    console.error(`[no-literals] FAILED: ${e.message}`);
    process.exit(1);
  }
}
