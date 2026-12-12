// Copy attribution and AI-use documents into public/ so the site can link to them.
import { copyFileSync } from "node:fs";

for (const f of ["AI_USE.md", "DATA_ATTRIBUTION.md", "LICENSE_StudyForrest_PDDL.txt"]) {
  copyFileSync(f, `public/${f}`);
}
console.log("[copy-docs] AI_USE.md, DATA_ATTRIBUTION.md, LICENSE_StudyForrest_PDDL.txt -> public/");
