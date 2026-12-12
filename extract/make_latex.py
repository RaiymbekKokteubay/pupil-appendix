"""Build a self-contained Overleaf folder for the 2-page PDF appendix.

Reads only public/data/*.json and figures/ (both produced earlier in the pipeline) and writes:
    appendix/numbers.tex    LaTeX macros for every number in the text (generated, never hand-typed)
    appendix/figures/*.pdf  vector figures copied from figures/
    appendix.zip            the folder, ready for Overleaf "Upload Project"

appendix/appendix.tex is hand-written prose and is not overwritten.

Usage:
    python extract/make_latex.py --data public/data --figures figures --out appendix
"""

from __future__ import annotations

import argparse
import json
import shutil
import sys
import zipfile
from pathlib import Path

FIGURES = ("A_retention", "B_patterns", "C_latents", "D_participant_error", "E_example_window")


def tex_escape(s: str) -> str:
    return s.replace("\\", r"\textbackslash{}").replace("&", r"\&").replace("%", r"\%").replace("_", r"\_")


def join_list(items: list[str]) -> str:
    if not items:
        return "none"
    if len(items) == 1:
        return items[0]
    return ", ".join(items[:-1]) + " and " + items[-1]


def num(n: int) -> str:
    return f"{n:,}".replace(",", "{,}")


def build_macros(data: Path, figures: Path) -> dict[str, str]:
    load = lambda f: json.loads((data / f).read_text())  # noqa: E731
    s, ret, pat, lat = load("summary.json"), load("retention.json"), load("ppca_patterns.json"), load("latents.json")
    pe, prov, win = load("participant_error.json"), load("provenance.json"), load("windows_test.json")
    meta = json.loads((figures / "figures_meta.json").read_text())
    if not all(r["pass"] for r in prov["reproduction"]) or not prov["provenance_verified"]:
        raise SystemExit("provenance.json reports a failed or unverified check; rerun extract.py")

    t, conc = ret["totals"], ret["concentration"]
    zero_train = [r for r in pe["rows"] if r["zero_train"]]
    flagged = [p for p in lat["participants"] if p["flag_small"]]
    w = win["windows"][meta["window_E"]]
    m = {
        # header / scope
        "nNative": num(t["native_windows"]),
        "nRecordings": str(t["recordings"]),
        "nRuns": str(len({r["segment"] for r in ret["by_participant_run"]})),
        "nBoundary": num(t["boundary_discarded"]),
        "nCandidates": num(s["candidate_windows"]),
        "nRetained": num(s["retained_windows"]),
        "nDropped": num(t["coverage_discarded"]),
        "nTrain": str(s["splits"]["train"]["windows"]),
        "nVal": str(s["splits"]["validation"]["windows"]),
        "nTest": str(s["splits"]["test"]["windows"]),
        "runTrain": str(s["splits"]["train"]["run"]),
        "runVal": str(s["splits"]["validation"]["run"]),
        "runTest": str(s["splits"]["test"]["run"]),
        "nPartSource": str(s["participants_source"]),
        "nPartRetained": str(s["participants_retained"]),
        "nPartTest": str(s["participants_test"]),
        "nPartTrain": str(s["splits"]["train"]["participants"]),
        "windowSeconds": f"{s['window_seconds']:g}",
        "windowPositions": str(s["window_positions"]),
        "rmsePPCA": f"{s['test_macro_rmse']['ppca']:.3f}",
        "rmseRankFour": f"{s['test_macro_rmse']['masked_rank4']:.3f}",
        "rmseVAE": f"{s['test_macro_rmse']['vae_seed_mean']:.3f}",
        # A
        "cutoffPct": f"{round(ret['cutoff']['coverage'] * 100)}",
        "cutoffBins": str(ret["cutoff"]["min_observed_bins"]),
        "zeroRetained": join_list([f"P{p}" for p in t["participants_zero_retained"]]),
        "topK": str(conc["top_k"]),
        "topKShare": f"{conc['top_k_share'] * 100:.0f}\\%",
        "topKList": join_list([f"P{p}" for p in conc["order"][: conc["top_k"]]]),
        "kForHalf": str(conc["k_for_half"]),
        # B
        "globalMean": f"{pat['scaling']['global_mean']:.1f}",
        "globalSd": f"{pat['scaling']['global_sd']:.1f}",
        "noiseSd": f"{pat['noise_sd_raw']:.1f}",
        # C
        "nPerm": num(lat["permutations"]),
        "rngSeed": str(lat["rng_seed"]),
        "flagMin": str(lat["flag_min"]),
        "flaggedList": join_list([f"P{p['participant']} ({p['n_test']})" for p in flagged]),
        # D
        "nZeroTrain": str(pe["n_zero_train"]),
        "zeroTrainList": join_list([f"P{r['participant']} ({r['test_windows']} test window"
                                    f"{'s' if r['test_windows'] != 1 else ''})" for r in zero_train]),
        # E
        "windowE": str(meta["window_E"]),
        "windowEPart": f"P{w['participant']}",
        "windowERun": str(w["segment"]),
        "windowEStart": f"{w['start_s']:.0f}",
        "windowECoverage": f"{w['coverage'] * 100:.0f}\\%",
        "windowERule": tex_escape(meta["window_rule"]),
        "vaeSeedE": meta["vae_seed"],
        # provenance
        "teamCommit": prov["commit"][:12],
        "nChecks": str(len(prov["reproduction"])),
        "nCrossChecks": str(len(prov["cross_checks"])),
    }
    for e in lat["eta2"]:
        name = ["One", "Two", "Three", "Four"][e["k"] - 1]
        m[f"eta{name}"] = f"{e['observed']:.2f}"
        m[f"etaPerm{name}"] = f"{e['perm_p95']:.2f}"
    return m


def write_numbers(macros: dict[str, str], path: Path) -> None:
    lines = [
        "% GENERATED by extract/make_latex.py from public/data/*.json. Do not edit by hand.",
        "% Every number in appendix.tex comes from these macros.",
    ]
    for k, v in macros.items():
        lines.append(f"\\newcommand{{\\{k}}}{{{v}}}")
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--data", type=Path, default=Path("public/data"))
    ap.add_argument("--figures", type=Path, default=Path("figures"))
    ap.add_argument("--out", type=Path, default=Path("appendix"))
    ap.add_argument("--entry", default="appendix.tex", help="hand-written .tex file that must exist in --out")
    args = ap.parse_args(argv)

    (args.out / "figures").mkdir(parents=True, exist_ok=True)
    write_numbers(build_macros(args.data, args.figures), args.out / "numbers.tex")
    for stem in FIGURES:
        shutil.copy2(args.figures / f"{stem}.pdf", args.out / "figures" / f"{stem}.pdf")
    for doc in ("LICENSE_StudyForrest_PDDL.txt",):
        shutil.copy2(doc, args.out / doc)
    if not (args.out / args.entry).exists():
        raise SystemExit(f"{args.out / args.entry} is missing")

    zpath = args.out.with_suffix(".zip")
    with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as z:
        for f in sorted(args.out.rglob("*")):
            build_output = f.suffix in (".aux", ".log", ".out", ".fls", ".fdb_latexmk", ".synctex.gz") \
                or (f.suffix == ".pdf" and f.parent.name != "figures")
            if f.is_file() and not build_output:
                z.write(f, f.relative_to(args.out.parent))
    print(f"[write] {args.out / 'numbers.tex'}")
    print(f"[write] {args.out / 'figures'}/*.pdf ({len(FIGURES)} figures)")
    print(f"[write] {zpath}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
