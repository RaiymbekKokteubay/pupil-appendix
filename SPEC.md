# SPEC — Interpretation appendix for "Evaluating Linear, Nonlinear, and Temporal Models of Partially Observed Pupil Dynamics"

Status: implemented through M9 (extract script, figures, site); M10 (Vercel deploy) not done by the student's
choice, and a 2-page LaTeX appendix was added instead (§9). M11 (takeaways) is the student's.
Author of interpretation text: the student. This spec contains no findings.

## 0. Scope

Two descriptive questions, answered only from files already saved in the team repo:

1. Who does the StudyForrest benchmark represent after quality control?
2. What do the four PPCA latent coordinates encode, descriptively?

Out of scope: model training or refitting, new data, the simulation study (its numbers are in
standardized units and must never appear on the site), physiological or psychological
interpretation, VAE latent interpretation (VAE appears only through its reconstructions and errors).

Deliverables:
- `extract/extract.py`: reads the team repo, runs checks, writes JSON to `public/data/`.
- `extract/make_figures.py`: renders static figures for the 2-page PDF appendix from that JSON.
- A one-page Next.js static site with five sections (A–E), deployed on Vercel from the student's own repo.
- `AI_USE.md`, `DATA_ATTRIBUTION.md`, `README.md`.

## 1. Input: the team repo

- Local path: `/Users/raiymbek/Desktop/STAT4243_Final_Project`
- Remote: https://github.com/kwang3704/STAT4243_Final_Project
- Pinned commit: `a6846b8b71c61c36b26963c6313609e046098501`
- Read-only. The extract script opens files for reading only and never writes inside this path.

### 1.1 Verified schemas

All schemas below were read from the files, not assumed. The extract script re-asserts each one (§5.1).

**`data/candidate_windows.csv`** — 2,295 rows × 12 columns, one row per candidate 16 s window.

| column | dtype | notes |
|---|---|---|
| participant | int64 | source IDs 22–36 |
| segment | int64 | film run 1, 2, 3 |
| split | str | train / validation / test (run 1 / 2 / 3) |
| start_sample | int64 | 1000 Hz samples from the original t=0 |
| end_sample_exclusive | int64 | |
| start_s | float64 | |
| end_s_exclusive | float64 | |
| observed_bins | int64 | 0–160 |
| coverage | float64 | observed_bins / 160 |
| retained_at_80_percent | bool | True iff observed_bins ≥ 128 |
| first_movie_frame | float64 | |
| last_movie_frame | float64 | |

**`data/window_manifest.csv`** — 775 rows, the same 12 columns and dtypes; all `retained_at_80_percent == True`.
Row order matches `windows.npz` on (participant, segment, start_s).

**`data/participant_attrition.csv`** — 15 rows × 15 columns, all int64:
`participant, recordings, {train,validation,test}_windows_{80,90,95,100}, total_windows_80`.
Includes the two participants with zero retained windows (23, 31).

**`data/recording_audit.csv`** — 45 rows (15 participants × 3 runs) × 39 columns. The columns used here:
`participant:int64, segment:int64, split:str, native_invalid_fraction:float64,
native_full_16s_windows:int64, boundary_purge_discarded_16s_windows:int64,
candidate_16s_windows_inside_purge:int64, coverage_discarded_16s_windows_at_80:int64,
windows_ge_80_percent:int64, windows_ge_90_percent:int64, windows_ge_95_percent:int64,
windows_fully_observed:int64, filename:str`.
The remaining 26 columns (sample-level purge/filter accounting) are read only by the schema assertion.
Verified identities for every row: native = boundary_purge_discarded + candidate;
candidate = coverage_discarded_at_80 + ge_80. Totals: 2,475 = 180 + 2,295; 2,295 = 1,520 + 775.

**`data/windows.npz`** (no pickles)

| key | shape | dtype |
|---|---|---|
| X | (775, 160) | float64; raw recorded pupil units, NaN where unobserved; observed range ≈ 377–3690 |
| mask | (775, 160) | bool; True iff X finite |
| participant | (775,) | int16 |
| segment | (775,) | int8 |
| start_s | (775,) | float64 |
| split | (775,) | <U10 |

**`data/preprocessing_config.json`** — used for `selection_min_observed_bins` (128),
`window_positions` (160), `bin_width_samples` (100 at 1000 Hz, so 0.1 s bins),
`attrition_thresholds_min_bins`, `pupil_units`, `interpretation`.

**`data/data_dictionary.json`** — field descriptions, including the `not_independent` note used in caveats.

**`verified_results/model_ppca.npz`**

| key | shape | dtype | notes |
|---|---|---|---|
| mean | (160,) | float64 | **standardized units** (range ≈ −0.051 to 0.036) |
| loading | (160, 4) | float64 | standardized units per unit latent; columns not orthogonal; column norms ≈ 11.0, 1.65, 1.34, 1.02 |
| sigma2 | () | float64 | 0.0303813, standardized variance |

**`verified_results/immutable_split_and_scaling.npz`**

| key | shape | dtype |
|---|---|---|
| train_indices / validation_indices / test_indices | (229,) / (274,) / (272,) | int64 |
| participant, segment | (775,) | int64 |
| start_s | (775,) | float64 |
| global_mean | () | float64 = 1495.9576946263116 |
| global_sd | () | float64 = 555.3049773295453 |

**`verified_results/test_reconstructions_and_latents.npz`** — 272 test windows; `test_indices`
equals `immutable_split_and_scaling.test_indices`; `X_test_raw` equals `windows.X[test_indices]` (NaN-aware).

| key | shape | dtype |
|---|---|---|
| test_indices | (272,) | int64 |
| X_test_raw | (272, 160) | float64, NaN where unobserved |
| mask_test | (272, 160) | bool |
| participant_test, segment_test | (272,) | int64 |
| start_s_test | (272,) | float64 |
| reconstruction_masked_rank4_raw | (272, 160) | float64, raw units, no NaN |
| scores_masked_rank4 | (272, 4) | float64 |
| reconstruction_ppca_raw | (272, 160) | float64 |
| posterior_mean_ppca | (272, 4) | float64 |
| posterior_covariance_ppca | (272, 4, 4) | float64 |
| reconstruction_vae_mlp_seed{17,29,43}_raw | (272, 160) | float64 |
| posterior_mean_vae_mlp_seed{17,29,43} | (272, 4) | float64 |
| posterior_logvar_vae_mlp_seed{17,29,43} | (272, 4) | float64 |

**`verified_results/heldout_perparticipant_rmse.csv`** — 60 rows × 11 columns (3 model families; 5 model fits × 12 test participants):
`model:str {masked_rank4, ppca, vae_mlp}, seed:str {deterministic, 17, 29, 43}, split:str {test},
participant:int64, windows:int64, observed_positions:int64, rmse_standardized:float64,
rmse_raw_pupil_units:float64, mae_standardized:float64, mae_raw_pupil_units:float64, framework:str`.
Only the `_raw_pupil_units` columns are used.

**`verified_results/empirical_results.csv`** — 5 rows; used only as a second cross-check, never as the source of the reproduction values.

**`data/LICENSE_StudyForrest_PDDL.txt`**, **`docs/THIRD_PARTY.md`** — attribution source text.

**`CHECKSUMS.sha256`** — 215 entries; used to verify input file identity before extraction.

### 1.2 Facts the site must state correctly

- The split is by **film run** (run 1 = train, run 2 = validation, run 3 = test), not by participant.
  The team's own docs say this is "not a designed evaluation on entirely unseen participants".
- Two of the 12 test participants (22 and 25) have no retained training windows. Participant 22 has 1 test window; participant 25 has 17.
- Test RMSE is **observed-input reconstruction**: the models see a test window's observed bins and
  are scored on those same bins. Reconstructions in the missing bins are never scored.
- All empirical errors are in raw recorded pupil units (arbitrary, not mm).
- Windows within a participant and run are dependent. The 13 retained participants are not 775 independent units.

## 2. Hard rules (enforced, see §5)

1. Every number on the site and in the figures comes from JSON written by `extract.py`. Section text has no numeric literals derived from data.
2. `extract.py` reproduces the report values (§5.2) before writing anything and exits non-zero if any differ.
3. Each chart has a placeholder for the student's 2–3 sentence takeaway, marked
   `TAKEAWAY — to be written by student`, plus a fixed "What this does not show" line.
4. Descriptive claims only. No physiological or psychological reading of the coordinates.
5. Raw pupil units only. No standardized values on the site, except where explicitly labeled in B's provenance note.
6. StudyForrest attribution and the PDDL notice are on the site and in the repo.
7. `AI_USE.md` records Claude Code use with the prompts.

## 3. Analyses

Common conventions:
- Time axis: bin `j` (0–159) is plotted at its center `t_j = (j + 0.5) × 0.1 s`, computed from `bin_width_samples` / 1000.
- Floats in JSON are rounded: raw pupil values to 1 decimal, shares/fractions to 4 decimals, RMSE to 3 decimals.
- Every JSON file has `"schema_version": 1` and a `"units"` field where relevant.
- Participant IDs are the source IDs (22–36), shown as `P22` etc.

### A. Retention (Q1)

**Computation**
- A1. Group `candidate_windows.csv` by (participant, segment): `candidate`, `retained`, `dropped = candidate − retained`.
  Cross-check: summed retained per participant × split equals `participant_attrition.{split}_windows_80`
  and equals counts in `window_manifest.csv`.
- A2. Histogram of `observed_bins` over all 2,295 candidates, bin width 8 bins (5% coverage), edges 0, 8, …, 160 (last bin closed).
  Also split by retained/dropped. Cutoff = `selection_min_observed_bins` from config (128), drawn as a rule at coverage 0.8, labeled "≥ 80% retained".
- A3. Concentration: sort the 13 retained participants by total retained windows (descending);
  cumulative share `cum_share_k` for k = 1..13. Headline = top-3 share (k is an open question, §8 Q2). Also per split.
- A4. Drop accounting per recording (45 rows) from `recording_audit.csv`: boundary-purge discarded, coverage-discarded at 80%, retained;
  plus `native_invalid_fraction`. Assert the two identities from §1.1.
- A5. Threshold sensitivity: total retained windows and number of retained participants at 80/90/95/100% (from `participant_attrition.csv`).
- Participants with zero retained windows (23, 31) stay in every table and are labeled.

**JSON** `public/data/retention.json`
```json
{
  "schema_version": 1,
  "cutoff": {"min_observed_bins": 128, "positions": 160, "coverage": 0.8},
  "by_participant_run": [{"participant": 22, "segment": 1, "split": "train", "candidate": 0, "retained": 0, "dropped": 0}],
  "coverage_hist": [{"bin_lo": 0, "bin_hi": 8, "retained": 0, "dropped": 0}],
  "concentration": {"order": [33], "cum_share": [0.0], "top_k": 3, "top_k_share": 0.0,
                    "by_split": {"train": {"order": [], "cum_share": []}}},
  "recordings": [{"participant": 22, "segment": 1, "native_windows": 0, "boundary_discarded": 0,
                  "coverage_discarded": 0, "retained": 0, "native_invalid_fraction": 0.0}],
  "thresholds": [{"pct": 80, "windows": 0, "participants": 0, "by_split": {"train": 0, "validation": 0, "test": 0}}],
  "totals": {"candidates": 2295, "retained": 775, "participants_total": 15, "participants_retained": 13}
}
```
(Values shown are shape placeholders only.)

**Charts** (Observable Plot)
- A1: horizontal stacked bars, one row per participant (15), faceted by run; segments = retained/dropped.
- A2: histogram, retained vs dropped stacked, vertical rule at 0.8.
- A3: step curve of cumulative share vs rank, with a highlighted point at k.
- A4: stacked bars per recording (collapsible "details" panel).

**Interactions**: toggle count vs share in A1; hover tooltips with exact counts; threshold selector (80/90/95/100) switches A1 and A5 to that threshold's columns.

**What this does not show**: why individual recordings had poor coverage (device, blinks, behavior), or whether the retained set represents the StudyForrest population; windows are dependent within participant and run.

### B. PPCA patterns (Q2)

**Computation** (units conversion is required, saved values are standardized):
- `mean_raw[j] = mean[j] × global_sd + global_mean`
- `loading_raw[j, k] = loading[j, k] × global_sd` (raw pupil units per unit of latent k)
- `noise_sd_raw = sqrt(sigma2) × global_sd`
- Descriptives per k (from `loading_raw`): column norm, min, max, time of min/max, and the 4×4 cosine-similarity matrix of loading columns (to show they are not orthogonal).
- The saved basis is used as-is (no rotation, no reordering, no sign flips).

**JSON** `public/data/ppca_patterns.json`
```json
{
  "schema_version": 1, "units": "raw recorded pupil units",
  "t_s": [0.05],
  "mean_raw": [0.0],
  "loading_raw": [[0.0, 0.0, 0.0, 0.0]],
  "noise_sd_raw": 0.0,
  "loading_stats": [{"k": 1, "norm": 0.0, "min": 0.0, "t_min": 0.0, "max": 0.0, "t_max": 0.0}],
  "loading_cosine": [[1.0, 0.0, 0.0, 0.0]],
  "scaling": {"global_mean": 0.0, "global_sd": 0.0, "source": "immutable_split_and_scaling.npz"}
}
```

**Charts**: (1) mean curve over 0–16 s; (2) four small-multiple loading curves with a zero line; (3) "mean + z·loading_k" panel.

**Interactions**: shared vs independent y-scale toggle for the small multiples; a coordinate selector (k) and slider z ∈ [−2, 2] that redraws `mean_raw + z × loading_raw[:, k]` (computed client-side from JSON values; the slider range is a UI constant, not data).

**What this does not show**: PPCA coordinates are only defined up to rotation. A different but equally fitting basis would give different curves, so the four patterns are one valid description, not unique "components". The curves describe the fitted model, not pupil physiology.

### C. Latent map (Q2)

**Computation** on `posterior_mean_ppca` (272 × 4), saved basis:
- Per participant: number of test windows; flagged if `n < FLAG_MIN` (default 5; open question §8 Q3). At the default, P22 (1) and P27 (3) are flagged.
- Per coordinate k: `eta2_k = SS_between / SS_total`, where SS_between = Σ_p n_p (mean_p − grand mean)² and SS_total = Σ_i (z_ik − grand mean)².
- Permutation baseline: shuffle participant labels 1,000 times (`numpy.random.default_rng(4243)`), recompute eta2_k; report median and 95th percentile.
- Sensitivity: eta2_k recomputed excluding flagged participants.
- Posterior SD per window and coordinate: `sqrt(diag(posterior_covariance_ppca))`, for tooltips.

**JSON** `public/data/latents.json`
```json
{
  "schema_version": 1,
  "points": [{"i": 0, "participant": 22, "segment": 3, "start_s": 0.0, "z": [0,0,0,0], "z_sd": [0,0,0,0]}],
  "participants": [{"participant": 22, "n_test": 1, "flag_small": true}],
  "eta2": [{"k": 1, "observed": 0.0, "perm_median": 0.0, "perm_p95": 0.0, "excluding_flagged": 0.0}],
  "flag_min": 5, "permutations": 1000, "rng_seed": 4243
}
```

**Charts**: scatter of z_x vs z_y (default 1 vs 2), colored by participant; flagged participants drawn with hollow markers. Bar chart of eta2_k with the permutation 95th percentile as a tick.

**Interactions**: x/y coordinate selectors (1–4); click a legend entry to highlight one participant and fade the others (12 categories is too many to read from color alone); tooltip shows participant, run, start time and z ± sd; clicking a point opens that window in E.

**What this does not show**: eta² measures how much each coordinate varies between participants within this one run and these 12 people. It does not show that the coordinates are person traits, it changes under rotation, and with 12 groups of unequal size it is inflated by chance (hence the permutation baseline).

### D. Test error vs. training data per participant (Q1)

(Renamed from "Unseen participants": the split is by run, and only 2 test participants lack training windows.)

**Computation**
- Recompute per-participant test RMSE from the arrays (pooled over that participant's observed bins, all their test windows), for masked rank four, PPCA and each VAE seed. Cross-check against `heldout_perparticipant_rmse.csv` (|Δ| < 1e-6).
- `vae_mean` per participant = mean of the three seed RMSEs; also the seed min/max.
- `train_windows` per participant = `participant_attrition.train_windows_80`, cross-checked against counts of `split == "train"` in `windows.npz`.
- `n_test_windows`, `observed_positions`, `zero_train` flag.

**JSON** `public/data/participant_error.json`
```json
{
  "schema_version": 1, "units": "raw recorded pupil units",
  "metric": "participant-level observed-input reconstruction RMSE",
  "rows": [{"participant": 22, "train_windows": 0, "test_windows": 1, "observed_positions": 0, "zero_train": true,
            "rmse": {"masked_rank4": 0.0, "ppca": 0.0, "vae_seed17": 0.0, "vae_seed29": 0.0, "vae_seed43": 0.0,
                     "vae_mean": 0.0, "vae_min": 0.0, "vae_max": 0.0}}],
  "macro": {"masked_rank4": 105.481, "ppca": 105.103, "vae_seed_mean": 146.089}
}
```

**Charts**: scatter, x = training windows (P22 and P25 at x = 0, labeled and outlined), y = test RMSE; one series per model, with VAE drawn as mean plus a seed min–max range. Companion dot plot sorted by participant comparing models side by side.

**Interactions**: model toggles; show/hide individual VAE seeds; tooltip with test windows and observed positions.

**What this does not show**: a participant-generalization result. Two zero-training participants (one with a single test window) cannot support a comparison; the training-window count also co-varies with each participant's data quality. Errors are on observed inputs that the models also saw.

### E. Window explorer

**Computation** for each of the 272 test windows:
- raw `X_test_raw` (null where unobserved), mask runs (list of [start, end) gap intervals),
- reconstructions: masked rank four, PPCA, VAE seeds 17/29/43,
- per-window RMSE on observed bins for each model, and coverage.
- Ordering: participant, then segment, then start_s.

**JSON** `public/data/windows_test.json` (~1.5 MB; loaded lazily when E scrolls into view)
```json
{
  "schema_version": 1, "units": "raw recorded pupil units", "t_s": [0.05],
  "windows": [{"i": 0, "test_index": 0, "participant": 22, "segment": 3, "start_s": 0.0, "coverage": 0.0,
               "raw": [0.0, null], "gaps": [[10, 25]],
               "recon": {"masked_rank4": [0.0], "ppca": [0.0], "vae_seed17": [0.0], "vae_seed29": [0.0], "vae_seed43": [0.0]},
               "rmse_observed": {"masked_rank4": 0.0, "ppca": 0.0, "vae_seed17": 0.0, "vae_seed29": 0.0, "vae_seed43": 0.0}}]
}
```

**Chart**: line chart over 0–16 s. Raw trace breaks at gaps (null values); gap intervals shaded. Reconstructions are solid over observed bins and dashed (lower opacity) over gap bins.

**Interactions**: participant filter + window selector (dropdown and previous/next buttons); model toggles (default: PPCA and VAE seed 17); VAE seed selector; table of per-window observed-bin RMSE. Deep-linkable via `#window=<i>`.

**What this does not show**: the dashed curves inside gaps were never scored. These are observed-input reconstructions, not tested imputation or forecasting. One window is not representative of a participant or model.

### Header strip (above A)
Computed from JSON: candidate and retained windows, split sizes, retained and test participants, three test RMSEs (participant-macro, raw units). Includes the units sentence and the run-split sentence from §1.2.

## 4. Architecture

### 4.1 Extract (Python, numpy + pandas only)
```
python extract/extract.py --team-repo /Users/raiymbek/Desktop/STAT4243_Final_Project --out public/data
```
Steps, in order (each step fails loudly with a clear message and a non-zero exit):
1. Verify the team repo HEAD equals the pinned commit (warn and require `--allow-commit-mismatch` otherwise) and that `git status --porcelain` lists no changes to tracked input files.
2. Verify SHA-256 of every input file against `CHECKSUMS.sha256`.
3. Load files with `np.load(..., allow_pickle=False)`; assert every schema in §1.1 (columns, dtypes, shapes, key sets).
4. Run the reproduction checks (§5.2) and cross-checks (§5.3).
5. Compute A–E; write JSON with sorted keys, fixed rounding, UTF-8, no timestamps (output is deterministic).
6. Write `public/data/provenance.json`: team repo URL, commit, input file SHA-256s, script SHA-256, numpy/pandas versions, the check results.

`extract/make_figures.py` (separate; uses matplotlib, decided in §8 Q1) reads only `public/data/*.json` and writes
`figures/A_retention.{svg,png}`, `B_patterns`, `C_latents`, `D_participant_error`, `E_example_window`
(the window for E is chosen by a CLI argument `--window i`). Size is set for a 2-page appendix: 3.3 in single-column width, 300 dpi PNG plus SVG.

### 4.2 Site
- Next.js (App Router, TypeScript, `output: "export"`), one page `app/page.tsx`, five section components.
- Data: JSON in `public/data/` fetched client-side; types in `lib/types.ts` mirror §3.
- **Charting library: Observable Plot** (`@observablehq/plot`). Why: it is a grammar for statistical
  graphics. Histograms (`binX`), rules, facets and small multiples are one-liners; line marks break on
  null/NaN natively, which E needs for gaps; output is SVG (crisp for screenshots, accessible); small and
  framework-agnostic (rendered into a ref in a `"use client"` component, works with static export).
  Recharts handles histograms, gap shading and faceting poorly; D3 alone is more code for the same charts.
- Each section: title, one-line question, chart(s), `TAKEAWAY — to be written by student` placeholder
  (visually distinct, e.g. a dashed box), "What this does not show" line, data-source note.
- Footer: StudyForrest attribution (Hanke et al. 2016, Sci. Data 3:160092, doi:10.1038/sdata.2016.92; PDDL),
  team report citation and repo link, AI use link, provenance (commit SHA from `provenance.json`).
- Light/dark aware, readable at 375 px width, color palette colorblind-safe.

### 4.3 Repo layout (`~/Desktop/pupil-appendix`)
```
pupil-appendix/
├── SPEC.md
├── README.md               # what, how to rebuild, links
├── AI_USE.md               # Claude Code use + prompts
├── DATA_ATTRIBUTION.md     # StudyForrest citation, PDDL text copy, team report citation
├── extract/
│   ├── extract.py
│   ├── make_figures.py
│   ├── requirements.txt    # numpy, pandas (pinned); requirements-figures.txt adds matplotlib
│   ├── make_latex.py       # added (§9): numbers.tex macros + figure copies for appendix/
│   └── tests/test_extract.py   # stdlib unittest
├── appendix/               # added (§9): appendix.tex, numbers.tex, figures/ for Overleaf
├── figures/                # exported SVG/PNG for the PDF appendix
├── app/ (layout.tsx, page.tsx, globals.css)
├── components/sections/{Header,Retention,Patterns,LatentMap,ParticipantError,WindowExplorer}.tsx
├── components/charts/PlotFigure.tsx   # generic Observable Plot wrapper
├── lib/{types.ts,data.ts}
├── public/data/*.json      # committed; Vercel never runs Python
├── scripts/check-data.mjs  # validates JSON keys/lengths before build
├── scripts/no-literals.mjs # fails if report numbers appear in TS/TSX/CSS source
├── scripts/no-literals.test.mjs  # node:test tests for the check above
├── next.config.ts, package.json, tsconfig.json
```

## 5. Checks and tests

### 5.1 Schema assertions
Every column, dtype, shape and npz key set listed in §1.1. Any mismatch → exit 1 with the file name and the difference.

### 5.2 Reproduction (fail loudly)

| quantity | expected | computed from |
|---|---|---|
| candidate windows | 2,295 | rows of candidate_windows.csv |
| retained windows | 775 | retained_at_80_percent sum; window_manifest rows; windows.npz rows |
| split sizes | 229 / 274 / 272 | windows.npz `split`; immutable index lengths |
| retained participants | 13 | unique windows.npz participant |
| test participants | 12 | unique participant_test |
| PPCA test RMSE | 105.103 | participant-macro, recomputed from reconstruction_ppca_raw |
| masked rank four test RMSE | 105.481 | same, from reconstruction_masked_rank4_raw |
| VAE seed mean | 146.089 | mean of the three seeds' participant-macro RMSEs |

Participant-macro RMSE: for each test participant, pool squared errors over all observed bins of all their test windows, take the square root, then average the 12 values equally. Compare after rounding to 3 decimals (counts exact).

### 5.3 Cross-checks
- `X_test_raw` equals `windows.X[test_indices]` (NaN-aware); `mask_test` equals `isfinite(X_test_raw)`.
- `test_indices` match between the two npz files; all point to `split == "test"`.
- Per-participant RMSEs match `heldout_perparticipant_rmse.csv` within 1e-6; macro values match `empirical_results.csv`.
- Retention counts agree across candidate_windows, window_manifest, participant_attrition, recording_audit, windows.npz.
- Recording-audit identities (§1.1).

### 5.4 Unit tests (`python -m unittest discover extract/tests`)
- Reproduction passes on the real repo.
- A tampered copy (one RMSE-relevant value changed in a temp copy of the npz) makes `extract.py` exit non-zero.
- eta² on a toy array with known answer; participant-macro RMSE on a toy array.
- Running extract twice gives byte-identical JSON.
- Units guard: no JSON value field from B/D/E lies inside the standardized range |x| < 5 where raw units are expected (mean_raw, raw traces, reconstructions).

### 5.5 Site checks
- `node scripts/check-data.mjs` (keys, array lengths 160/272/4, no NaN).
- `node scripts/no-literals.mjs`: fails if a report value appears as a number in `app/`, `components/` or `lib/`
  (`.ts`, `.tsx`, `.js`, `.mjs`, `.css`). The forbidden values are not listed in the script: they are the
  `expected` and `computed` values of the reproduction records in `public/data/provenance.json` (§5.2), so the
  list cannot drift from `extract.py`. Every number token is compared at its own precision:
  - an RMSE value matches when the token equals it rounded or truncated to the token's decimals
    (for PPCA: `105.1`, `105.10`, `105.103`, `105.1026`, `105.102604`; for the VAE mean also `146.0`, `146.1`);
  - a count matches as an integer, including comma-grouped (`2,295`), with a trailing `.0`, or as one
    part of a comma list (`[3,272]`);
  - counts below 100 (the participant counts 12 and 13) are skipped: they are too common in UI code to check;
  - a missing source folder is an error, not a pass.
- `npm test` (`node --test "scripts/*.test.mjs"`): tests for the check above. Full-precision, rounded and
  truncated values are caught; unrelated numbers (`0.229`, `146.2`, `#272727`, `1,000`) are not; every scanned
  file type fails the CLI; the real source passes against the real `provenance.json`.
- `npx tsc --noEmit`, `npm run lint`, `npm run build` (static export to `out/`).
- Manual: every section has its takeaway placeholder and "what this does not show" line; page works at 375 px.

## 6. Build and deploy
1. `python -m venv .venv && pip install -r extract/requirements.txt`
2. `python extract/extract.py --team-repo /Users/raiymbek/Desktop/STAT4243_Final_Project --out public/data`
3. `python -m unittest discover extract/tests`
4. `pip install -r extract/requirements-figures.txt && python extract/make_figures.py --data public/data --out figures --window <i>`
5. `npm ci && npm run check && npm run build` (`check` = check-data, no-literals, `npm test`, `tsc --noEmit`)
6. Commit (including `public/data/` and `figures/`), push to the student's new GitHub repo.
7. Vercel: import the repo, framework preset Next.js, default build command; output is the static export. No environment variables. Production deploy from `main`; previews from branches.

## 7. Milestones

| # | Milestone | Acceptance criteria |
|---|---|---|
| M0 | Repo scaffold: README, AI_USE.md, DATA_ATTRIBUTION.md, .gitignore | Files exist; AI_USE.md holds the prompts so far; attribution text matches docs/THIRD_PARTY.md |
| M1 | extract.py: provenance, checksums, schema assertions, reproduction + cross-checks | Prints all §5.2 values, exits 0 on the real repo; exits 1 on a tampered copy; writes provenance.json; unit tests pass |
| M2 | Analysis A → retention.json | Totals equal 2,295/775; identities asserted; tests pass |
| M3 | Analysis B → ppca_patterns.json | mean_raw on the order of global_mean; loadings in raw units; units test passes |
| M4 | Analysis C → latents.json | 272 points; eta² toy test passes; permutation deterministic with seed |
| M5 | Analyses D, E → participant_error.json, windows_test.json | 12 rows; matches heldout CSV within 1e-6; 272 windows; determinism test passes |
| M6 | make_figures.py | Five SVG+PNG figures render from JSON only; readable at 3.3 in width |
| M7 | Next.js scaffold, data loading, header strip, footer, empty sections with placeholders | `npm run build` succeeds; check-data and no-literals pass |
| M8 | Sections A–B charts + interactions | Charts match JSON; work at 375 px |
| M9 | Sections C–E charts + interactions (incl. C→E linking, deep link) | Same; E lazy-loads |
| M10 | Vercel deploy | Public URL serves the export; provenance SHA visible in footer |
| M11 | Student writes takeaways (not Claude) | All placeholders replaced by the student |

## 8. Open questions (answer before the relevant milestone)

1. **Figures dependency (M6). Resolved:** matplotlib is allowed in `extract/make_figures.py` only (via `extract/requirements-figures.txt`). `extract.py` stays numpy + pandas.
2. **Top-k in A3.** Default k = 3. Different k, or report the k reaching 50%? *Default used; both are reported (`top_k_share`, `k_for_half`).*
3. **Small-n flag in C.** Default: fewer than 5 test windows (flags P22, P27). Different threshold? *Default used.*
4. **Permutation baseline in C.** OK to add it (1,000 shuffles, seed 4243)? *Default used.*
5. **Models shown.** Include masked rank four in D and E (default yes), and which VAE seed is the default overlay in E (default 17)? *Default used.*
6. **Team consent for a public site.** The team repo's `docs/THIRD_PARTY.md` says no license is granted for team-authored code; the site republishes team results (derived numbers, reconstructions). Have teammates agreed to a public URL, or should the Vercel deployment be password-protected / unlisted? *Open. No public site was deployed (§9), so
   this matters only if one is deployed later; the PDF appendix still shows team results.*
7. **Credit line.** How should the team and report be credited on the site (names, link to the team repo)?
   *Open for the site. The LaTeX appendix credits the team by name with a link to the team repo and commit.*
8. **Course rules.** Does the extra credit allow a public site, and does AI_USE.md need this planning conversation verbatim or an excerpt? *Open. AI_USE.md records the
   prompts verbatim.*
9. **Validation-split latents.** Only test latents are saved. Is test-only acceptable for C (no recomputation of latents allowed under "no model training")? *Test-only used.*
10. **Coordinate selection for the PDF.** With only 2 pages, which views go into the appendix (default: A1, A3, B small multiples, C eta² bars, D scatter, one E window)? *Answered by the LaTeX appendix:
   one figure per section A–E (§9).*

## 9. Implementation notes and deviations (recorded during M1–M9)

- **C, colour by participant → strip plot + highlight.** Twelve categorical colours fail the palette's colour-vision separation for scatter plots (only three slots validate all-pairs). C therefore uses a strip plot (one row per participant) and lets the viewer highlight up to three participants; all other points stay in one colour. The η² chart and its permutation reference are unchanged.
- **Open-question defaults used:** top-k = 3 (Q2), flag threshold < 5 test windows (Q3), permutation baseline on (Q4), masked rank four shown in D and E with VAE seed 17 as the default overlay (Q5). Figure E uses `--window median-coverage` (the window whose coverage is closest to the median), which avoids picking a window by eye.
- **No ESLint.** Next.js 16 no longer ships `next lint`; the site checks are `tsc --noEmit`, `scripts/check-data.mjs` and `scripts/no-literals.mjs`, plus `next build`.
- **Pinned versions** (each at least two weeks old at build time): next 16.4.6, react 19.3.1, @observablehq/plot 0.6.19, typescript 5.9.3; numpy 2.4.4, pandas 3.0.2, matplotlib 3.10.8.
- **Extra JSON:** `summary.json` (header strip) and `provenance.json` (commit, checksums, check results) in addition to the five analysis files.
- **Docs on the site:** `scripts/copy-docs.mjs` copies AI_USE.md, DATA_ATTRIBUTION.md and the PDDL text into `public/` at build time so the footer links work.
- **No Vercel deployment (M10 not done).** The student chose not to deploy; the site builds and passes its
  checks but has no public URL. Open questions 6–8 therefore stay open.
- **LaTeX appendix (added, not in the original plan).** `extract/make_latex.py` reads only `public/data/*.json`
  and writes `appendix/numbers.tex` (every number in the appendix as a generated macro) and copies the vector
  PDF figures into `appendix/figures/`. `appendix/appendix.tex` was written by Claude Code and holds method
  descriptions, captions, descriptive counts and the "what this does not show" lines; the five takeaway boxes
  are empty for the student. The student should review that prose before submitting it under their name.
- **Figures also exported as PDF** (vector, for LaTeX) in addition to SVG and PNG.
- **Literal check fixed after review.** The first `no-literals.mjs` searched for fixed short strings that had
  to be followed by a non-digit, so the full report values (`105.103`, `105.481`, `146.089`) passed
  unnoticed; this spec's list had `146.0` but not the rounded `146.1`. The check now reads the values from
  `provenance.json` and compares at each token's precision (§5.5), and it has its own tests (`npm test`).
- **Front-end redesign (changes §4.2; no analysis, data or wording of findings changed).**
  - *One view at a time.* A side rail (`components/Shell.tsx`) switches between seven views: Overview, A–E and
    Sources (the former header and footer). Each view has its own hash (`#retention`, …); `#window=<i>` still
    deep-links into E. Under 900 px the rail becomes a bar across the top. Without JavaScript all views show
    in one column.
  - *Overview.* The stat tiles are replaced by one test window replayed in real time
    (`components/PupilReplay.tsx`): a disc whose diameter is proportional to the recorded value, beside its
    trace. The window is the one the PDF appendix uses for figure E (`figures/figures_meta.json`), read at
    build time. Window counts are a proportional strip and the three test RMSEs are bars, all from
    `summary.json`.
  - *Single light theme* (the "light/dark aware" requirement is dropped). Yellow rail, black and white,
    and blue / red / gold for series (PPCA / VAE / masked rank four). The triad passes the palette
    validator on a white surface for all pairs; gold is under 3:1 against white, so every chart using it
    keeps a legend, a distinct marker or line swatch, and a table.
  - *Type.* Archivo (variable, width axis), self-hosted at build time through `next/font/google`; the build
    needs network access to fetch it once.
