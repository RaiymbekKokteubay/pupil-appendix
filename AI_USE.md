# AI use

The course asks for documented AI use with the relevant prompts. This file records it.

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

## What Claude Code did not do

- It does not write the interpretation text. Every "TAKEAWAY" placeholder on the site and in the PDF is written by the student.
- It did not modify the team repository, train or refit any model, or add data.

## Prompts

Prompts are recorded verbatim in order. The student's local path and other personal details are left as they were typed.

### Prompt 1

The student pasted the following spec prompt, which they described as written with Claude, and added the note underneath.

> I need you to write a spec, not code. Output one file: SPEC.md.
>
> CONTEXT
> I'm a student on a 4-person course project (STAT GU4243, Columbia). Our final
> report, "Evaluating Linear, Nonlinear, and Temporal Models of Partially Observed
> Pupil Dynamics", is already submitted. The team repo is
> https://github.com/kwang3704/STAT4243_Final_Project and I have it cloned at
> [LOCAL PATH]. Treat that repo as read-only input. Do not modify it.
>
> I'm doing individual extra-credit work: a data-interpretation appendix on top of
> the project. I want a small static site on Vercel that shows the analyses
> interactively, plus static figures I can put in a 2-page PDF appendix.
>
> OBJECTIVE
> Answer two questions using only files already saved in the team repo. No model
> training, no new data.
> 1. Who does the real-data (StudyForrest) benchmark represent after quality
>    control?
> 2. What do the four latent coordinates encode?
>
> INPUT FILES (in the team repo)
> - data/candidate_windows.csv        all 2,295 candidate windows with coverage
>                                     and a retained flag
> - data/participant_attrition.csv    retained windows per participant and split
> - data/recording_audit.csv          per-recording invalid-sample statistics
> - data/window_manifest.csv          the 775 retained windows
> - data/windows.npz                  X, mask, participant, segment, start_s, split
> - verified_results/model_ppca.npz   mean, loading (160x4), sigma2
> - verified_results/test_reconstructions_and_latents.npz
>                                     raw test windows, masks, participant ids,
>                                     reconstructions and latent means for masked
>                                     rank four, PPCA, and three VAE seeds
> - verified_results/heldout_perparticipant_rmse.csv
> - verified_results/immutable_split_and_scaling.npz
> Start by opening each file and recording its real columns, shapes, and dtypes in
> the spec. Do not guess schemas.
>
> ANALYSES
> A. Retention. Kept vs dropped windows by participant and by run. Coverage
>    distribution with the 80% cutoff marked. Share of retained windows coming
>    from the top participants.
> B. PPCA patterns. The four loading curves and the mean curve over 0 to 16 s.
> C. Latent map. The 272 test windows by PPCA coordinate, colored by participant.
>    For each coordinate, the fraction of variance explained by participant
>    identity (between-participant over total sum of squares). Flag participants
>    with very few windows.
> D. Unseen participants. Per-participant test RMSE for each model against that
>    participant's number of training windows. Mark participants with zero
>    training windows.
> E. Window explorer. Choose a test window and see the raw trace with missing
>    bins shown as gaps, with the PPCA and VAE reconstructions overlaid.
>
> ARCHITECTURE
> - A Python extract script (numpy, pandas only) that reads the team repo from a
>   path argument, runs A to E, and writes compact JSON to the site's
>   public/data/. It also exports static PNG or SVG figures for the PDF appendix.
> - A Next.js static site (TypeScript, App Router, static export). One page, five
>   sections. No backend, no database, no auth. Recommend one charting library
>   and justify it.
> - Deployed on Vercel from my own new repo.
>
> HARD RULES
> - Every number on the site is computed by the extract script from the input
>   files. Nothing is typed in by hand.
> - The extract script must first reproduce these values from the report and fail
>   loudly if any differ: 2,295 candidate windows, 775 retained, splits
>   229/274/272, 13 retained participants, 12 test participants, PPCA test RMSE
>   105.103, masked rank four 105.481, VAE seed mean 146.089.
> - Interpretation text is mine to write. Leave a clearly marked placeholder under
>   each chart for a 2 to 3 sentence takeaway. Do not write findings before the
>   numbers exist.
> - Descriptive claims only. No physiological or psychological interpretation of
>   the latent coordinates. Each section gets a "what this does not show" line.
> - Units: empirical errors are in raw recorded pupil units. Do not mix them with
>   the simulation's standardized units. The simulation is out of scope.
> - Include the StudyForrest data attribution and license note
>   (data/LICENSE_StudyForrest_PDDL.txt).
> - Include an AI_USE.md that records that Claude Code was used and keeps the
>   prompts, since the course asks for documented AI use.
>
> WHAT THE SPEC MUST CONTAIN
> 1. Verified schemas of every input file.
> 2. For each analysis: exact computation, output JSON shape, chart type, and
>    interactions.
> 3. Repo layout.
> 4. Build and deploy steps.
> 5. Tests and the checks listed above.
> 6. Milestones small enough to finish one at a time, with acceptance criteria.
> 7. Open questions for me. Ask before assuming.
>
> Do not write any implementation code yet. Write SPEC.md and stop.

> this is the spec my claude wrote, go through the codebase and if u need more info(like the paper, ipynb file that was run etc) lmk and see if the spec makes sense

Result: a review of the prompt against the repository (no files written).

### Prompt 2

> write spec urself

Claude Code asked two questions; the student answered:

- Where should SPEC.md go? → `~/Desktop/pupil-appendix` (a new folder that becomes the student's own repo).
- How to treat PPCA rotation non-identifiability? → Show the saved basis as-is, with a caveat.

Result: `SPEC.md`.

### Prompt 3

> yes use matplotlib, start M0

Result: SPEC open question 1 marked resolved (matplotlib allowed in `extract/make_figures.py` only); M0 scaffold files.

### Prompt 4

> commit it and start do the rest

Result: commits for M0 through M9: `extract/extract.py` with provenance, schema, reproduction and cross-checks; 13 unit tests; `extract/make_figures.py`; the Next.js site with sections A–E. Claude Code chose the open-question defaults recorded in SPEC.md §9 and did not write any takeaway text. Deployment (M10) was left for the student to confirm.

### Prompt 5

> nah its fine, lets just add apendix in overleaf

Result: no deployment. `extract/make_latex.py` writes `appendix/numbers.tex` (every number as a LaTeX macro generated from the extracted JSON), copies vector PDF figures, and zips `appendix/` for Overleaf upload. Claude Code wrote `appendix/appendix.tex` with method descriptions, figure captions and "what this does not show" lines only; the five takeaway boxes are left empty for the student.

