# Pupil dynamics interpretation appendix

Individual extra-credit appendix for the STAT GU4243 team project *Evaluating Linear, Nonlinear, and Temporal Models of Partially Observed Pupil Dynamics*.

It answers two descriptive questions using only files already saved in the team repository (no model training, no new data):

1. Who does the StudyForrest benchmark represent after quality control?
2. What do the four PPCA latent coordinates encode, descriptively?

The output is a one-page static site (Next.js on Vercel) and static figures for a 2-page PDF appendix.

**Status:** M0 (scaffold). See [SPEC.md](SPEC.md) for the full design, checks and milestones.

## Inputs

The team repository at commit `a6846b8b71c61c36b26963c6313609e046098501`, read-only:
https://github.com/kwang3704/STAT4243_Final_Project

## Rebuild (once implemented)

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r extract/requirements.txt
python extract/extract.py --team-repo /path/to/STAT4243_Final_Project --out public/data
python -m unittest discover extract/tests
pip install -r extract/requirements-figures.txt
python extract/make_figures.py --data public/data --out figures --window <i>
npm ci && npm run build
```

`extract.py` reproduces the report's headline values first and stops with an error if any differ. Every number on the site comes from the JSON it writes.

## Units

All empirical errors and pupil values are in raw recorded (arbitrary) pupil units. The team project's simulation study uses standardized units and is out of scope here.

## Attribution and AI use

- Data: StudyForrest, PDDL. See [DATA_ATTRIBUTION.md](DATA_ATTRIBUTION.md).
- AI assistance: see [AI_USE.md](AI_USE.md).
