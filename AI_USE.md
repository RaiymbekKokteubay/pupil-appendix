# AI use

This file records how AI was used for this appendix.

## Tool

- **Claude Code** (Anthropic's CLI coding agent), model Claude Opus 5.5.
- Used from the start of this appendix (December 2026).

## What Claude Code did

- Read the team repository read-only and recorded the real schemas, shapes and dtypes of the input files.
- Recomputed the report's headline values from the saved arrays to confirm the planned checks can pass
  (participant-macro test RMSE: masked rank four 105.481, PPCA 105.103, VAE seed mean 146.089).
- Reviewed the original spec prompt against the files and pointed out problems (run-based split mislabeled as
  "unseen participants", PPCA parameters stored in standardized units, PPCA rotation non-identifiability,
  inflation of the between-participant share with small groups, unscored reconstructions inside gaps).
- Wrote `SPEC.md`, then the M0 scaffold (`README.md`, `DATA_ATTRIBUTION.md`, `.gitignore`, this file).
- Wrote the extract script, its tests, the figure script and the Next.js site (M1–M9), rendered the figures and pages in a headless browser to check layout, and fixed what it saw.
- Wrote the LaTeX appendix, including the section added to the report, and drafted its five takeaways. Each number in them is a generated macro, and the build stops if the data no longer support a claim.

## What Claude Code did not do

- It did not modify the team repository, train or refit any model, or add data.
