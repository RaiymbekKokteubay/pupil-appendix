# Pupil dynamics interpretation appendix

Individual extra-credit appendix for the STAT GU4243 team project *Evaluating Linear, Nonlinear, and Temporal Models of Partially Observed Pupil Dynamics*.

It answers two descriptive questions using only files already saved in the team repository (no model training, no new data):

1. Who does the StudyForrest benchmark represent after quality control?
2. What do the four PPCA latent coordinates encode, descriptively?

The output is a one-page static site (Next.js on Vercel) and static figures for a 2-page PDF appendix.

**Status:** M0–M9 done (extract, checks, figures, site) plus the 2-page LaTeX appendix. The site is not deployed. The LaTeX appendix has drafted takeaways; the site still shows takeaway placeholders. See [SPEC.md](SPEC.md) for the design, checks and milestones.

## Inputs

The team repository at commit `a6846b8b71c61c36b26963c6313609e046098501`, read-only:
https://github.com/kwang3704/STAT4243_Final_Project

## Rebuild

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r extract/requirements.txt
python extract/extract.py --team-repo /path/to/STAT4243_Final_Project --out public/data
python -m unittest discover extract/tests
pip install -r extract/requirements-figures.txt
python extract/make_figures.py --data public/data --out figures --window median-coverage
npm ci
npm run check   # JSON checks, no hand-typed report values, TypeScript
npm run build   # static export to out/
python extract/make_latex.py --data public/data --figures figures --out appendix   # Overleaf folder + appendix.zip
python extract/make_figures.py --data public/data --out figures/neurips --window median-coverage --width 2.7
python extract/make_latex.py --figures figures/neurips --out overleaf/interpretation --entry interpretation.tex
```

## PDF appendix (Overleaf)

Upload `appendix.zip` to Overleaf (New Project → Upload Project) and compile `appendix/appendix.tex` with pdfLaTeX.
Write each takeaway in the second argument of `\takeaway{A}{...}` etc. Do not type numbers into the text: they come from
`appendix/numbers.tex`, which `make_latex.py` regenerates.

### Inside the team report

`overleaf/interpretation/` is the same appendix laid out for the report's single-column NeurIPS style, with
2.7 in figures placed in pairs. It is uploaded to the report's Overleaf copy as the folder
`Pupil_Dynamics_Overleaf_final/interpretation/` and included by one line in `main.tex`, after the team appendix:

```latex
\input{sections/appendix}
\input{interpretation/interpretation}
```

It starts on a new page as section F, after the 13 original pages, and adds 3 pages. Takeaways are
`\takeaway{\thesubsection}{...}` in `interpretation/interpretation.tex`. After regenerating, re-upload `numbers.tex` and
`figures/*.pdf`.

`extract.py` reproduces the report's headline values first and stops with an error if any differ. Every number on the site comes from the JSON it writes.

## Layout

- `extract/extract.py`: reads the team repo, verifies it, writes `public/data/*.json`
- `extract/make_figures.py`: appendix figures in `figures/` (SVG + 300 dpi PNG), from the JSON only
- `app/`, `components/`, `lib/`: Next.js static site (Observable Plot charts)
- `scripts/`: build-time checks

## Units

All empirical errors and pupil values are in raw recorded (arbitrary) pupil units. The team project's simulation study uses standardized units and is out of scope here.

## Attribution and AI use

- Data: StudyForrest, PDDL. See [DATA_ATTRIBUTION.md](DATA_ATTRIBUTION.md).
- AI assistance: see [AI_USE.md](AI_USE.md).
