// Validate the extracted JSON before building: required keys, array lengths, no NaN, checks passed.
import { readFileSync } from "node:fs";

const load = (f) => JSON.parse(readFileSync(`public/data/${f}`, "utf8"));
const errors = [];
const need = (cond, msg) => cond || errors.push(msg);

const files = ["summary", "retention", "ppca_patterns", "latents", "participant_error", "windows_test", "provenance"];
const d = Object.fromEntries(files.map((f) => [f, load(`${f}.json`)]));
for (const f of files) need(d[f].schema_version === 1, `${f}: schema_version != 1`);

const P = d.summary.window_positions;
const nTest = d.summary.splits.test.windows;
const K = d.ppca_patterns.loading_raw[0]?.length;
need(K === 4, `ppca_patterns: expected 4 coordinates, got ${K}`);
need(d.ppca_patterns.t_s.length === P && d.ppca_patterns.mean_raw.length === P, "ppca_patterns: wrong curve length");
need(d.ppca_patterns.loading_raw.length === P, "ppca_patterns: loading_raw rows != positions");
need(d.latents.points.length === nTest, "latents: points != test windows");
need(d.latents.points.every((p) => p.z.length === K && p.z_sd.length === K), "latents: wrong z length");
need(d.latents.eta2.length === K, "latents: eta2 length");
need(d.participant_error.rows.length === d.summary.participants_test, "participant_error: rows != test participants");
need(d.windows_test.windows.length === nTest, "windows_test: windows != test windows");
for (const w of d.windows_test.windows) {
  if (w.raw.length !== P) errors.push(`window ${w.i}: raw length`);
  for (const m of d.windows_test.models) if (w.recon[m].length !== P) errors.push(`window ${w.i}: ${m} length`);
}
need(d.retention.coverage_hist.reduce((a, h) => a + h.retained + h.dropped, 0) === d.retention.totals.candidates,
  "retention: histogram total != candidates");
need(d.provenance.reproduction.every((r) => r.pass), "provenance: a reproduction check did not pass");
need(d.provenance.provenance_verified === true, "provenance: inputs not verified (extract ran with --skip-provenance-checks)");

// JSON cannot hold NaN/Infinity, but guard against stringly values sneaking in.
const raw = files.map((f) => readFileSync(`public/data/${f}.json`, "utf8")).join("");
need(!/NaN|Infinity/.test(raw), "NaN or Infinity found in JSON");

if (errors.length) {
  console.error("[check-data] FAILED\n  " + errors.join("\n  "));
  process.exit(1);
}
console.log(`[check-data] ok: ${files.length} files, ${nTest} test windows, ${P} positions`);
