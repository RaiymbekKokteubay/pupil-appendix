// Fail if report values were typed into site source instead of read from extracted JSON.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const FORBIDDEN = ["2295", "2,295", "775", "229", "274", "272", "105.1", "105.48", "146.0", "146.1"];
const ROOTS = ["app", "components", "lib"];
const hits = [];

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(tsx?|css)$/.test(name)) {
      readFileSync(p, "utf8")
        .split("\n")
        .forEach((line, i) => {
          for (const f of FORBIDDEN) {
            const re = new RegExp(`(^|[^0-9.])${f.replace(/[.,]/g, (c) => `\\${c}`)}([^0-9]|$)`);
            if (re.test(line)) hits.push(`${p}:${i + 1}: "${f}" in: ${line.trim()}`);
          }
        });
    }
  }
}
ROOTS.forEach(walk);
if (hits.length) {
  console.error("[no-literals] FAILED: report values typed into source\n  " + hits.join("\n  "));
  process.exit(1);
}
console.log(`[no-literals] ok: no report values in ${ROOTS.join(", ")}`);
