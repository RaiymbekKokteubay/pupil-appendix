"""Render static appendix figures from the JSON written by extract.py.

Reads only public/data/*.json; never touches the team repository.

Usage:
    python extract/make_figures.py --data public/data --out figures --window median-coverage
    python extract/make_figures.py --data public/data --out figures --window 57

Dependencies: matplotlib (plus numpy, already required by extract.py).
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402

# Reference palette (dataviz skill, light mode). Slots 1-3 validate all-pairs.
INK = "#0b0b0b"
INK2 = "#52514e"
MUTED = "#898781"
GRID = "#e1e0d9"
AXIS = "#c3c2b7"
NEUTRAL_FILL = "#d6d5ce"
GAP_FILL = "#f0efec"
BLUE, ORANGE, AQUA = "#2a78d6", "#eb6834", "#1baf7a"
MODEL_STYLE = {
    "ppca": {"color": BLUE, "label": "PPCA", "marker": "o"},
    "vae": {"color": ORANGE, "label": "VAE", "marker": "s"},
    "masked_rank4": {"color": AQUA, "label": "Masked rank four", "marker": "^"},
}

WIDTH_IN = 3.3
DPI = 300

plt.rcParams.update({
    "font.family": "sans-serif",
    "font.sans-serif": ["Helvetica", "Arial", "DejaVu Sans"],
    "font.size": 7,
    "axes.titlesize": 7,
    "axes.labelsize": 7,
    "xtick.labelsize": 6,
    "ytick.labelsize": 6,
    "legend.fontsize": 6,
    "axes.edgecolor": AXIS,
    "axes.labelcolor": INK2,
    "axes.titlecolor": INK,
    "axes.titleweight": "bold",
    "axes.titlelocation": "left",
    "xtick.color": MUTED,
    "ytick.color": MUTED,
    "axes.spines.top": False,
    "axes.spines.right": False,
    "axes.grid": False,
    "grid.color": GRID,
    "grid.linewidth": 0.5,
    "lines.linewidth": 1.0,
    "legend.frameon": False,
    "svg.hashsalt": "pupil-appendix",
    "svg.fonttype": "none",
    "pdf.fonttype": 42,
})


def load(data: Path, name: str) -> dict:
    return json.loads((data / name).read_text())


def save(fig, out: Path, stem: str) -> list[Path]:
    paths = [out / f"{stem}.svg", out / f"{stem}.png", out / f"{stem}.pdf"]
    fig.savefig(paths[0], bbox_inches="tight", metadata={"Date": None})
    fig.savefig(paths[1], dpi=DPI, bbox_inches="tight", metadata={"Software": None})
    fig.savefig(paths[2], bbox_inches="tight", metadata={"CreationDate": None, "ModDate": None})
    plt.close(fig)
    return paths


def ygrid(ax):
    ax.yaxis.grid(True)
    ax.set_axisbelow(True)


def fig_retention(data: Path, out: Path):
    ret = load(data, "retention.json")
    fig = plt.figure(figsize=(WIDTH_IN, 3.7), layout="constrained")
    gs = fig.add_gridspec(2, 2, height_ratios=[1.3, 1])
    # (a) retained vs dropped per participant, one column per run
    sub = gs[0, :].subgridspec(1, 3, wspace=0.08)
    participants = sorted({x["participant"] for x in ret["by_participant_run"]})
    ypos = {p: i for i, p in enumerate(participants)}
    xmax = max(x["candidate"] for x in ret["by_participant_run"])
    for j, seg in enumerate((1, 2, 3)):
        ax = fig.add_subplot(sub[0, j])
        rows = [x for x in ret["by_participant_run"] if x["segment"] == seg]
        y = [ypos[x["participant"]] for x in rows]
        kept = [x["retained"] for x in rows]
        dropped = [x["dropped"] for x in rows]
        ax.barh(y, kept, color=BLUE, height=0.7, label="Retained", edgecolor="white", linewidth=0.5)
        ax.barh(y, dropped, left=kept, color=NEUTRAL_FILL, height=0.7, label="Dropped",
                edgecolor="white", linewidth=0.5)
        ax.set_xlim(0, xmax * 1.05)
        ax.set_ylim(len(participants) - 0.5, -0.5)
        ax.set_yticks(range(len(participants)))
        ax.set_yticklabels([f"P{p}" for p in participants] if j == 0 else [])
        ax.tick_params(axis="y", length=0)
        split = rows[0]["split"]
        ax.set_title(f"Run {seg} ({split})", fontweight="normal", color=INK2)
        if j == 1:
            ax.set_xlabel("Candidate windows")
    fig.suptitle("a  Windows retained at the coverage cutoff" if WIDTH_IN >= 3.2 else "a  Retained at cutoff", x=0.0, ha="left", fontsize=7,
                 fontweight="bold", color=INK)
    handles = [plt.Rectangle((0, 0), 1, 1, color=BLUE), plt.Rectangle((0, 0), 1, 1, color=NEUTRAL_FILL)]
    fig.legend(handles, ["Retained", "Dropped"], loc="outside upper right", ncol=2)

    # (b) coverage histogram
    ax = fig.add_subplot(gs[1, 0])
    hist = ret["coverage_hist"]
    left = [h["cov_lo"] for h in hist]
    width = [h["cov_hi"] - h["cov_lo"] for h in hist]
    kept = [h["retained"] for h in hist]
    dropped = [h["dropped"] for h in hist]
    ax.bar(left, dropped, width=width, align="edge", color=NEUTRAL_FILL, edgecolor="white", linewidth=0.5)
    ax.bar(left, kept, width=width, bottom=dropped, align="edge", color=BLUE, edgecolor="white", linewidth=0.5)
    cut = ret["cutoff"]["coverage"]
    ax.axvline(cut, color=INK, linewidth=0.8, linestyle=(0, (3, 2)))
    ax.set_ylim(0, ax.get_ylim()[1] * 1.12)
    ax.text(cut, ax.get_ylim()[1], f"≥ {cut:.0%} kept ", va="top", ha="right", fontsize=6, color=INK)
    ax.set_xlim(0, 1)
    ax.xaxis.set_major_formatter(matplotlib.ticker.PercentFormatter(1.0, decimals=0))
    ax.set_xlabel("Observed coverage")
    ax.set_ylabel("Candidate windows")
    ax.set_title("b  Coverage of all candidates")
    ygrid(ax)

    # (c) cumulative share of retained windows
    ax = fig.add_subplot(gs[1, 1])
    conc = ret["concentration"]
    n = len(conc["order"])
    xs = np.arange(1, n + 1)
    ax.step(np.r_[0, xs], np.r_[0, conc["cum_share"]], where="post", color=BLUE, linewidth=1.2)
    k = conc["top_k"]
    ax.plot([k], [conc["top_k_share"]], "o", color=BLUE, markersize=4, markeredgecolor="white")
    ax.annotate(f"top {k}: {conc['top_k_share']:.0%}", (k, conc["top_k_share"]), xytext=(4, -10),
                textcoords="offset points", fontsize=6, color=INK)
    ax.set_xlim(0, n)
    ax.set_ylim(0, 1.02)
    ax.set_xticks(xs[::2])
    ax.yaxis.set_major_formatter(matplotlib.ticker.PercentFormatter(1.0, decimals=0))
    ax.set_xlabel("Participants (ranked)")
    ax.set_ylabel("Share of retained windows")
    ax.set_title("c  Concentration")
    ygrid(ax)
    return save(fig, out, "A_retention")


def fig_patterns(data: Path, out: Path):
    pat = load(data, "ppca_patterns.json")
    t = np.array(pat["t_s"])
    load_raw = np.array(pat["loading_raw"])
    fig = plt.figure(figsize=(WIDTH_IN, 3.1), layout="constrained")
    gs = fig.add_gridspec(3, 2, height_ratios=[1, 1, 1])
    ax = fig.add_subplot(gs[0, :])
    ax.plot(t, pat["mean_raw"], color=INK, linewidth=1.2)
    ax.set_xlim(0, 16)
    ax.set_title("a  Mean curve")
    ax.set_ylabel("Pupil (raw units)")
    ygrid(ax)
    for k in range(load_raw.shape[1]):
        ax = fig.add_subplot(gs[1 + k // 2, k % 2])
        ax.axhline(0, color=AXIS, linewidth=0.6)
        ax.plot(t, load_raw[:, k], color=BLUE, linewidth=1.2)
        ax.set_xlim(0, 16)
        ax.set_title(f"{'bcde'[k]}  Coordinate {k + 1} loading")
        if k >= 2:
            ax.set_xlabel("Time in window (s)")
        if k % 2 == 0:
            ax.set_ylabel("Raw units per unit z")
        ygrid(ax)
    fig.text(1.0, -0.01, "Independent y-scales; saved PPCA basis (defined only up to rotation).",
             ha="right", va="top", fontsize=5.5, color=MUTED, transform=fig.transFigure)
    return save(fig, out, "B_patterns")


def fig_latents(data: Path, out: Path):
    lat = load(data, "latents.json")
    pts = lat["points"]
    parts = [p["participant"] for p in lat["participants"]]
    flagged = {p["participant"] for p in lat["participants"] if p["flag_small"]}
    ypos = {p: i for i, p in enumerate(parts)}
    z = np.array([p["z"] for p in pts])
    who = np.array([p["participant"] for p in pts])
    fig = plt.figure(figsize=(WIDTH_IN, 3.6), layout="constrained")
    top, bottom = fig.subfigures(2, 1, height_ratios=[0.85, 2])

    ax = top.subplots()
    eta = lat["eta2"]
    ks = [e["k"] for e in eta]
    ax.bar(ks, [e["observed"] for e in eta], width=0.55, color=BLUE)
    ax.scatter(ks, [e["perm_p95"] for e in eta], marker="_", s=180, color=INK, linewidths=1.2,
               label=f"95th pct. of {lat['permutations']} label shuffles", zorder=3)
    for e in eta:
        ax.text(e["k"], max(e["observed"], e["perm_p95"]) + 0.03, f"{e['observed']:.2f}",
                ha="center", va="bottom", fontsize=6, color=INK)
    ax.set_xticks(ks)
    ax.set_xticklabels([f"z{k}" for k in ks])
    ax.set_ylim(0, 1.05)
    ax.set_ylabel("η² (between / total)")
    ax.set_title("a  Variance share explained by participant")
    ax.legend(loc="upper right")
    ygrid(ax)

    rng = np.random.default_rng(0)  # vertical jitter only; purely visual
    jitter = rng.uniform(-0.25, 0.25, size=len(pts))
    axes = bottom.subplots(1, z.shape[1], sharey=True)
    bottom.suptitle("b  Test-window coordinates by participant", x=0.0, ha="left", fontsize=7,
                    fontweight="bold", color=INK)
    y = np.array([ypos[p] for p in who]) + jitter
    small = np.isin(who, list(flagged))
    for k, ax in enumerate(axes):
        ax.scatter(z[~small, k], y[~small], s=5, color=BLUE, alpha=0.55, linewidths=0)
        ax.scatter(z[small, k], y[small], s=9, facecolors="none", edgecolors=INK, linewidths=0.6)
        ax.set_ylim(len(parts) - 0.5, -0.5)
        ax.set_yticks(range(len(parts)))
        ax.set_yticklabels([f"P{p}{'*' if p in flagged else ''}" for p in parts])
        ax.tick_params(axis="y", length=0)
        ax.xaxis.set_major_locator(matplotlib.ticker.MaxNLocator(3))
        ax.set_xlabel(f"z{k + 1}")
        ax.xaxis.grid(True)
        ax.set_axisbelow(True)
    fig.text(1.0, -0.01, f"* fewer than {lat['flag_min']} test windows (hollow markers). Saved PPCA basis.",
             ha="right", va="top", fontsize=5.5, color=MUTED, transform=fig.transFigure)
    return save(fig, out, "C_latents")


def fig_participant_error(data: Path, out: Path):
    pe = load(data, "participant_error.json")
    rows = pe["rows"]
    x = np.array([r["train_windows"] for r in rows], float)
    fig, ax = plt.subplots(figsize=(WIDTH_IN, 2.25), layout="constrained")
    dodge = {"masked_rank4": -0.6, "ppca": 0.0, "vae": 0.6}
    for key in ("masked_rank4", "ppca"):
        st = MODEL_STYLE[key]
        ax.scatter(x + dodge[key], [r["rmse"][key] for r in rows], s=14, marker=st["marker"], color=st["color"],
                   edgecolors="white", linewidths=0.5, label=st["label"], zorder=3)
    st = MODEL_STYLE["vae"]
    ax.vlines(x + dodge["vae"], [r["rmse"]["vae_min"] for r in rows], [r["rmse"]["vae_max"] for r in rows],
              color=st["color"], linewidth=1.0, zorder=2)
    ax.scatter(x + dodge["vae"], [r["rmse"]["vae_mean"] for r in rows], s=14, marker=st["marker"],
               color=st["color"], edgecolors="white", linewidths=0.5, label="VAE (seed mean, min–max)", zorder=3)
    for r in rows:
        if r["zero_train"]:
            n = r["test_windows"]
            ann = ax.annotate(f"P{r['participant']}\n{n} test win.", (dodge["masked_rank4"], r["rmse"]["masked_rank4"]),
                              xytext=(-5, 0), textcoords="offset points", fontsize=5.5, color=INK,
                              va="center", ha="right", linespacing=1.0)
            ann.set_in_layout(False)
    ax.axvspan(-1.5, 1.5, color=GAP_FILL, zorder=0, linewidth=0)
    ax.set_ylim(min(ax.get_ylim()[0], 40), ax.get_ylim()[1] * 1.04)
    ax.text(0, ax.get_ylim()[0] + 2, "no training\nwindows", ha="center", va="bottom", fontsize=5.5, color=INK2)
    ax.set_xlim(-9, x.max() + 3)
    ax.set_xticks(np.arange(0, x.max() + 1, 10))
    ax.set_xlabel("Retained training windows (run 1)")
    ax.set_ylabel("Test RMSE (raw pupil units)")
    ax.set_title("Per-participant observed-input reconstruction error")
    fig.legend(loc="outside lower center", ncol=3 if WIDTH_IN >= 3.2 else 2, columnspacing=0.8, handletextpad=0.2)
    ygrid(ax)
    return save(fig, out, "D_participant_error")


def choose_window(win: dict, spec: str) -> int:
    windows = win["windows"]
    if spec == "median-coverage":
        cov = np.array([w["coverage"] for w in windows])
        return int(np.argmin(np.abs(cov - np.median(cov))))
    i = int(spec)
    if not 0 <= i < len(windows):
        raise SystemExit(f"--window must be in 0..{len(windows) - 1}")
    return i


def fig_window(data: Path, out: Path, spec: str, vae_seed: str):
    win = load(data, "windows_test.json")
    i = choose_window(win, spec)
    w = win["windows"][i]
    t = np.array(win["t_s"])
    dt = t[1] - t[0]
    raw = np.array([np.nan if v is None else v for v in w["raw"]])
    observed = np.isfinite(raw)
    fig, ax = plt.subplots(figsize=(WIDTH_IN, 2.0), layout="constrained")
    for a, b in w["gaps"]:
        ax.axvspan(t[a] - dt / 2, t[b - 1] + dt / 2, color=GAP_FILL, linewidth=0, zorder=0)
    for key, label, color in (("ppca", "PPCA", BLUE), (f"vae_seed{vae_seed}", f"VAE seed {vae_seed}", ORANGE)):
        rec = np.array(w["recon"][key])
        solid = np.where(observed, rec, np.nan)
        # dashed over gaps, extended one bin each side so segments connect
        gap_mask = ~observed | np.r_[~observed[1:], False] | np.r_[False, ~observed[:-1]]
        dashed = np.where(gap_mask, rec, np.nan)
        ax.plot(t, solid, color=color, linewidth=1.1, label=f"{label} (RMSE {w['rmse_observed'][key]:.1f})")
        ax.plot(t, dashed, color=color, linewidth=0.9, linestyle=(0, (2, 1.5)), alpha=0.6)
    ax.plot(t, raw, color=INK, linewidth=1.2, label="Recorded", zorder=4)
    ax.set_xlim(0, 16)
    ax.set_xlabel("Time in window (s)")
    ax.set_ylabel("Pupil (raw units)")
    ax.set_title(f"Test window {i}: P{w['participant']}, run {w['segment']}, "
                 f"start {w['start_s']:.0f} s, coverage {w['coverage']:.0%}")
    fig.legend(loc="outside lower center", ncol=3 if WIDTH_IN >= 3.2 else 2, columnspacing=0.8, handletextpad=0.3)
    # The caption (LaTeX) explains shading and dashes; no in-figure note, so it cannot collide with the legend.
    ygrid(ax)
    return save(fig, out, "E_example_window"), i


def main(argv=None) -> int:
    global WIDTH_IN
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--data", type=Path, default=Path("public/data"))
    ap.add_argument("--out", type=Path, default=Path("figures"))
    ap.add_argument("--window", required=True,
                    help="test window index (0-271) for figure E, or 'median-coverage'")
    ap.add_argument("--vae-seed", default="17", choices=("17", "29", "43"))
    ap.add_argument("--width", type=float, default=WIDTH_IN, help="figure width in inches (heights stay fixed)")
    args = ap.parse_args(argv)
    WIDTH_IN = args.width
    args.out.mkdir(parents=True, exist_ok=True)
    written = []
    written += fig_retention(args.data, args.out)
    written += fig_patterns(args.data, args.out)
    written += fig_latents(args.data, args.out)
    written += fig_participant_error(args.data, args.out)
    paths, i = fig_window(args.data, args.out, args.window, args.vae_seed)
    written += paths
    meta = {"window_E": i, "window_rule": args.window, "vae_seed": args.vae_seed,
            "files": sorted(p.name for p in written)}
    (args.out / "figures_meta.json").write_text(json.dumps(meta, indent=1, sort_keys=True) + "\n")
    for p in written:
        print(f"[write] {p}")
    print(f"figure E uses test window {i}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
