"""Extract descriptive analyses A-E from the team repository into JSON.

Reads the STAT4243 team repository (read-only), verifies provenance and schemas,
reproduces the report's headline values, then writes compact JSON for the site.

Usage:
    python extract/extract.py --team-repo /path/to/STAT4243_Final_Project --out public/data

Dependencies: numpy and pandas only (plus the Python standard library).
Any failed check prints "CHECK FAILED" to stderr and exits with status 1 before
any file is written.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import platform
import subprocess
import sys
from pathlib import Path

import numpy as np
import pandas as pd

SCHEMA_VERSION = 1
TEAM_REPO_URL = "https://github.com/kwang3704/STAT4243_Final_Project"
PINNED_COMMIT = "a6846b8b71c61c36b26963c6313609e046098501"
UNITS = "raw recorded pupil units (arbitrary, not mm)"

# Values reported in the submitted final report. These are the only data-derived
# constants in this repository; they exist to be checked, never displayed.
EXPECTED = {
    "candidate_windows": 2295,
    "retained_windows": 775,
    "split_train": 229,
    "split_validation": 274,
    "split_test": 272,
    "retained_participants": 13,
    "test_participants": 12,
    "rmse_ppca": 105.103,
    "rmse_masked_rank4": 105.481,
    "rmse_vae_seed_mean": 146.089,
}

# Analysis settings (SPEC section 3 and 8 defaults). Not data.
TOP_K = 3
FLAG_MIN = 5
PERMUTATIONS = 1000
RNG_SEED = 4243
HIST_BIN_WIDTH = 8  # bins of the 160-position window (5% coverage)
VAE_SEEDS = (17, 29, 43)
MODEL_KEYS = ("masked_rank4", "ppca", "vae_seed17", "vae_seed29", "vae_seed43")
RECON_ARRAY = {
    "masked_rank4": "reconstruction_masked_rank4_raw",
    "ppca": "reconstruction_ppca_raw",
    "vae_seed17": "reconstruction_vae_mlp_seed17_raw",
    "vae_seed29": "reconstruction_vae_mlp_seed29_raw",
    "vae_seed43": "reconstruction_vae_mlp_seed43_raw",
}
# (model, seed) labels used in heldout_perparticipant_rmse.csv
CSV_MODEL = {
    "masked_rank4": ("masked_rank4", "deterministic"),
    "ppca": ("ppca", "deterministic"),
    "vae_seed17": ("vae_mlp", "17"),
    "vae_seed29": ("vae_mlp", "29"),
    "vae_seed43": ("vae_mlp", "43"),
}
CSV_EMPIRICAL_MODEL = {
    "masked_rank4": "masked_rank4",
    "ppca": "ppca",
    "vae_seed17": "vae_mlp_seed17",
    "vae_seed29": "vae_mlp_seed29",
    "vae_seed43": "vae_mlp_seed43",
}

INPUT_FILES = (
    "data/candidate_windows.csv",
    "data/participant_attrition.csv",
    "data/recording_audit.csv",
    "data/window_manifest.csv",
    "data/windows.npz",
    "data/preprocessing_config.json",
    "data/data_dictionary.json",
    "data/LICENSE_StudyForrest_PDDL.txt",
    "verified_results/model_ppca.npz",
    "verified_results/immutable_split_and_scaling.npz",
    "verified_results/test_reconstructions_and_latents.npz",
    "verified_results/heldout_perparticipant_rmse.csv",
    "verified_results/empirical_results.csv",
)

# ---------------------------------------------------------------------------
# Schemas (SPEC section 1.1). "str" accepts pandas' object/str/string dtypes.
# ---------------------------------------------------------------------------
WINDOW_CSV_SCHEMA = {
    "participant": "int64",
    "segment": "int64",
    "split": "str",
    "start_sample": "int64",
    "end_sample_exclusive": "int64",
    "start_s": "float64",
    "end_s_exclusive": "float64",
    "observed_bins": "int64",
    "coverage": "float64",
    "retained_at_80_percent": "bool",
    "first_movie_frame": "float64",
    "last_movie_frame": "float64",
}
ATTRITION_SCHEMA = {"participant": "int64", "recordings": "int64"}
for _split in ("train", "validation", "test"):
    for _pct in (80, 90, 95, 100):
        ATTRITION_SCHEMA[f"{_split}_windows_{_pct}"] = "int64"
ATTRITION_SCHEMA["total_windows_80"] = "int64"

_AUDIT_INT = (
    "native_samples native_invalid_samples purge_start_samples purge_end_samples "
    "retained_start_sample_inclusive retained_end_sample_exclusive samples_after_boundary_purge "
    "invalid_samples_after_purge invalid_samples_after_expansion "
    "extra_invalid_samples_from_200ms_margins valid_intervals_after_expansion filtered_intervals "
    "discarded_short_intervals discarded_short_interval_samples discarded_filter_edge_samples "
    "retained_samples_after_filter_and_edges full_100ms_bins_inside_purge retained_100ms_bins "
    "partial_bin_samples_discarded native_full_16s_windows boundary_purge_discarded_16s_windows "
    "candidate_16s_windows_inside_purge coverage_discarded_16s_windows_at_80 windows_ge_80_percent "
    "windows_ge_90_percent windows_ge_95_percent windows_fully_observed"
).split()
_AUDIT_FLOAT = (
    "native_duration_s native_invalid_fraction retained_start_s retained_end_s_exclusive "
    "first_candidate_start_s last_candidate_end_s_exclusive first_movie_frame_after_purge "
    "last_movie_frame_after_purge"
).split()
AUDIT_COLUMN_ORDER = (
    "participant segment split native_samples native_duration_s native_invalid_samples "
    "native_invalid_fraction purge_start_samples purge_end_samples retained_start_sample_inclusive "
    "retained_end_sample_exclusive retained_start_s retained_end_s_exclusive "
    "samples_after_boundary_purge invalid_samples_after_purge invalid_samples_after_expansion "
    "extra_invalid_samples_from_200ms_margins valid_intervals_after_expansion filtered_intervals "
    "discarded_short_intervals discarded_short_interval_samples discarded_filter_edge_samples "
    "retained_samples_after_filter_and_edges full_100ms_bins_inside_purge retained_100ms_bins "
    "partial_bin_samples_discarded native_full_16s_windows boundary_purge_discarded_16s_windows "
    "candidate_16s_windows_inside_purge coverage_discarded_16s_windows_at_80 windows_ge_80_percent "
    "windows_ge_90_percent windows_ge_95_percent windows_fully_observed first_candidate_start_s "
    "last_candidate_end_s_exclusive first_movie_frame_after_purge last_movie_frame_after_purge filename"
).split()
AUDIT_SCHEMA = {}
for _c in AUDIT_COLUMN_ORDER:
    if _c in ("participant", "segment") or _c in _AUDIT_INT:
        AUDIT_SCHEMA[_c] = "int64"
    elif _c in _AUDIT_FLOAT:
        AUDIT_SCHEMA[_c] = "float64"
    else:
        AUDIT_SCHEMA[_c] = "str"

HELDOUT_SCHEMA = {
    "model": "str",
    "seed": "str",
    "split": "str",
    "participant": "int64",
    "windows": "int64",
    "observed_positions": "int64",
    "rmse_standardized": "float64",
    "rmse_raw_pupil_units": "float64",
    "mae_standardized": "float64",
    "mae_raw_pupil_units": "float64",
    "framework": "str",
}
EMPIRICAL_SCHEMA = {
    "model": "str",
    "train_rmse": "float64",
    "validation_rmse": "float64",
    "test_rmse": "float64",
    "metric": "str",
    "units": "str",
    "train_validation_source": "str",
    "test_source": "str",
}

CSV_SCHEMAS = {
    "data/candidate_windows.csv": (WINDOW_CSV_SCHEMA, 2295),
    "data/window_manifest.csv": (WINDOW_CSV_SCHEMA, 775),
    "data/participant_attrition.csv": (ATTRITION_SCHEMA, 15),
    "data/recording_audit.csv": (AUDIT_SCHEMA, 45),
    "verified_results/heldout_perparticipant_rmse.csv": (HELDOUT_SCHEMA, 60),
    "verified_results/empirical_results.csv": (EMPIRICAL_SCHEMA, 5),
}

_TEST_NPZ = {
    "test_indices": ((272,), "int64"),
    "X_test_raw": ((272, 160), "float64"),
    "mask_test": ((272, 160), "bool"),
    "participant_test": ((272,), "int64"),
    "segment_test": ((272,), "int64"),
    "start_s_test": ((272,), "float64"),
    "reconstruction_masked_rank4_raw": ((272, 160), "float64"),
    "scores_masked_rank4": ((272, 4), "float64"),
    "reconstruction_ppca_raw": ((272, 160), "float64"),
    "posterior_mean_ppca": ((272, 4), "float64"),
    "posterior_covariance_ppca": ((272, 4, 4), "float64"),
}
for _s in VAE_SEEDS:
    _TEST_NPZ[f"reconstruction_vae_mlp_seed{_s}_raw"] = ((272, 160), "float64")
    _TEST_NPZ[f"posterior_mean_vae_mlp_seed{_s}"] = ((272, 4), "float64")
    _TEST_NPZ[f"posterior_logvar_vae_mlp_seed{_s}"] = ((272, 4), "float64")

NPZ_SCHEMAS = {
    "data/windows.npz": {
        "X": ((775, 160), "float64"),
        "mask": ((775, 160), "bool"),
        "participant": ((775,), "int16"),
        "segment": ((775,), "int8"),
        "start_s": ((775,), "float64"),
        "split": ((775,), "<U10"),
    },
    "verified_results/model_ppca.npz": {
        "mean": ((160,), "float64"),
        "loading": ((160, 4), "float64"),
        "sigma2": ((), "float64"),
    },
    "verified_results/immutable_split_and_scaling.npz": {
        "train_indices": ((229,), "int64"),
        "validation_indices": ((274,), "int64"),
        "test_indices": ((272,), "int64"),
        "participant": ((775,), "int64"),
        "segment": ((775,), "int64"),
        "start_s": ((775,), "float64"),
        "global_mean": ((), "float64"),
        "global_sd": ((), "float64"),
    },
    "verified_results/test_reconstructions_and_latents.npz": _TEST_NPZ,
}


class CheckError(Exception):
    """Raised when any provenance, schema, reproduction or consistency check fails."""


def require(condition: bool, message: str) -> None:
    if not condition:
        raise CheckError(message)


# ---------------------------------------------------------------------------
# Loading and verification
# ---------------------------------------------------------------------------
def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def verify_git(repo: Path, allow_commit_mismatch: bool) -> str:
    try:
        head = subprocess.run(
            ["git", "-C", str(repo), "rev-parse", "HEAD"],
            capture_output=True, text=True, check=True,
        ).stdout.strip()
        dirty = subprocess.run(
            ["git", "-C", str(repo), "status", "--porcelain", "--", *INPUT_FILES, "CHECKSUMS.sha256"],
            capture_output=True, text=True, check=True,
        ).stdout.strip()
    except (OSError, subprocess.CalledProcessError) as e:
        raise CheckError(f"git check failed for {repo}: {e}") from e
    if head != PINNED_COMMIT:
        msg = f"team repo HEAD {head} != pinned commit {PINNED_COMMIT}"
        if not allow_commit_mismatch:
            raise CheckError(msg + " (pass --allow-commit-mismatch to override)")
        print(f"WARNING: {msg}", file=sys.stderr)
    require(dirty == "", f"team repo input files have local changes:\n{dirty}")
    return head


def verify_checksums(repo: Path) -> dict[str, str]:
    manifest = repo / "CHECKSUMS.sha256"
    require(manifest.is_file(), f"missing {manifest}")
    listed = {}
    for line in manifest.read_text().splitlines():
        if line.strip():
            digest, name = line.split(maxsplit=1)
            listed[name.strip()] = digest
    hashes = {}
    for rel in INPUT_FILES:
        path = repo / rel
        require(path.is_file(), f"missing input file {rel}")
        require(rel in listed, f"{rel} not listed in CHECKSUMS.sha256")
        actual = sha256_file(path)
        require(actual == listed[rel], f"checksum mismatch for {rel}: {actual} != {listed[rel]}")
        hashes[rel] = actual
    return hashes


def dtype_matches(actual, expected: str) -> bool:
    if expected == "str":
        return str(actual) in ("object", "str", "string")
    return str(actual) == expected


def load_csv(repo: Path, rel: str) -> pd.DataFrame:
    schema, nrows = CSV_SCHEMAS[rel]
    df = pd.read_csv(repo / rel)
    require(list(df.columns) == list(schema), f"{rel}: columns {list(df.columns)} != {list(schema)}")
    require(len(df) == nrows, f"{rel}: {len(df)} rows, expected {nrows}")
    for col, dt in schema.items():
        require(dtype_matches(df[col].dtype, dt), f"{rel}: column {col} dtype {df[col].dtype}, expected {dt}")
    return df


def load_npz(repo: Path, rel: str) -> dict[str, np.ndarray]:
    schema = NPZ_SCHEMAS[rel]
    with np.load(repo / rel, allow_pickle=False) as z:
        arrays = {k: z[k] for k in z.files}
    require(set(arrays) == set(schema), f"{rel}: keys {sorted(arrays)} != {sorted(schema)}")
    for key, (shape, dt) in schema.items():
        a = arrays[key]
        require(a.shape == shape, f"{rel}:{key} shape {a.shape}, expected {shape}")
        require(str(a.dtype) == dt, f"{rel}:{key} dtype {a.dtype}, expected {dt}")
    return arrays


def load_inputs(repo: Path) -> dict:
    d = {rel: load_csv(repo, rel) for rel in CSV_SCHEMAS}
    d.update({rel: load_npz(repo, rel) for rel in NPZ_SCHEMAS})
    d["config"] = json.loads((repo / "data/preprocessing_config.json").read_text())
    d["dictionary"] = json.loads((repo / "data/data_dictionary.json").read_text())
    for key in ("selection_min_observed_bins", "window_positions", "bin_width_samples",
                "sampling_frequency_hz", "attrition_thresholds_min_bins", "split_by_run"):
        require(key in d["config"], f"preprocessing_config.json missing {key}")
    return d


# ---------------------------------------------------------------------------
# Core statistics (unit-tested)
# ---------------------------------------------------------------------------
def participant_rmse(recon: np.ndarray, x: np.ndarray, mask: np.ndarray, participant: np.ndarray) -> dict[int, float]:
    """RMSE per participant, pooling squared error over all observed bins of all their windows."""
    out = {}
    for p in np.unique(participant):
        rows = participant == p
        err = (recon[rows] - x[rows])[mask[rows]]
        out[int(p)] = float(np.sqrt(np.mean(err ** 2)))
    return out


def macro_rmse(recon: np.ndarray, x: np.ndarray, mask: np.ndarray, participant: np.ndarray) -> float:
    """Participant-macro RMSE: equal-weight mean of per-participant RMSEs."""
    return float(np.mean(list(participant_rmse(recon, x, mask, participant).values())))


def eta_squared(values: np.ndarray, groups: np.ndarray) -> float:
    """Between-group sum of squares over total sum of squares for a 1-D array."""
    grand = values.mean()
    ss_total = float(np.sum((values - grand) ** 2))
    ss_between = 0.0
    for g in np.unique(groups):
        v = values[groups == g]
        ss_between += len(v) * (v.mean() - grand) ** 2
    return float(ss_between / ss_total)


def gap_runs(mask_row: np.ndarray) -> list[list[int]]:
    """Half-open [start, end) intervals where mask_row is False."""
    runs, start = [], None
    for j, observed in enumerate(mask_row):
        if not observed and start is None:
            start = j
        elif observed and start is not None:
            runs.append([start, j])
            start = None
    if start is not None:
        runs.append([start, len(mask_row)])
    return runs


# ---------------------------------------------------------------------------
# Checks
# ---------------------------------------------------------------------------
def reproduce(d: dict) -> tuple[list[dict], dict]:
    """SPEC 5.2: recompute report values and compare. Returns (records, macro rmse)."""
    cand = d["data/candidate_windows.csv"]
    man = d["data/window_manifest.csv"]
    w = d["data/windows.npz"]
    imm = d["verified_results/immutable_split_and_scaling.npz"]
    t = d["verified_results/test_reconstructions_and_latents.npz"]

    split_counts = {s: int((w["split"] == s).sum()) for s in ("train", "validation", "test")}
    for s in split_counts:
        require(len(imm[f"{s}_indices"]) == split_counts[s],
                f"{s}: immutable index length {len(imm[f'{s}_indices'])} != windows.npz count {split_counts[s]}")
    retained_sum = int(cand["retained_at_80_percent"].sum())
    require(retained_sum == len(man) == w["X"].shape[0],
            f"retained counts disagree: candidate flag {retained_sum}, manifest {len(man)}, npz {w['X'].shape[0]}")

    macro = {m: macro_rmse(t[RECON_ARRAY[m]], t["X_test_raw"], t["mask_test"], t["participant_test"])
             for m in MODEL_KEYS}
    vae_mean = float(np.mean([macro[f"vae_seed{s}"] for s in VAE_SEEDS]))

    computed = {
        "candidate_windows": len(cand),
        "retained_windows": retained_sum,
        "split_train": split_counts["train"],
        "split_validation": split_counts["validation"],
        "split_test": split_counts["test"],
        "retained_participants": int(len(np.unique(w["participant"]))),
        "test_participants": int(len(np.unique(t["participant_test"]))),
        "rmse_ppca": macro["ppca"],
        "rmse_masked_rank4": macro["masked_rank4"],
        "rmse_vae_seed_mean": vae_mean,
    }
    records, failures = [], []
    for name, expected in EXPECTED.items():
        value = computed[name]
        ok = round(value, 3) == expected if isinstance(expected, float) else value == expected
        records.append({"check": name, "expected": expected,
                        "computed": round(value, 6) if isinstance(value, float) else value, "pass": ok})
        if not ok:
            failures.append(f"{name}: expected {expected}, computed {value}")
    require(not failures, "report values not reproduced:\n  " + "\n  ".join(failures))
    macro["vae_seed_mean"] = vae_mean
    return records, macro


def cross_check(d: dict) -> list[str]:
    """SPEC 5.3 consistency checks. Returns descriptions of passed checks."""
    passed = []
    cand = d["data/candidate_windows.csv"]
    man = d["data/window_manifest.csv"]
    att = d["data/participant_attrition.csv"]
    aud = d["data/recording_audit.csv"]
    w = d["data/windows.npz"]
    imm = d["verified_results/immutable_split_and_scaling.npz"]
    t = d["verified_results/test_reconstructions_and_latents.npz"]
    held = d["verified_results/heldout_perparticipant_rmse.csv"]
    emp = d["verified_results/empirical_results.csv"]
    cfg = d["config"]

    # windows.npz internal consistency and alignment with the manifest
    require(np.array_equal(w["mask"], np.isfinite(w["X"])), "windows.npz: mask != isfinite(X)")
    require(np.array_equal(man[["participant", "segment"]].to_numpy(),
                           np.c_[w["participant"], w["segment"]].astype(np.int64))
            and np.array_equal(man["start_s"].to_numpy(), w["start_s"]),
            "window_manifest.csv row order does not match windows.npz")
    require(np.array_equal(man["observed_bins"].to_numpy(), w["mask"].sum(axis=1)),
            "manifest observed_bins != windows.npz mask counts")
    run_split = {int(k): v for k, v in cfg["split_by_run"].items()}
    require(all(run_split[int(s)] == sp for s, sp in zip(w["segment"], w["split"])),
            "windows.npz split does not follow split_by_run")
    passed.append("windows.npz mask/X, manifest alignment, run-based split")

    # immutable split arrays
    require(np.array_equal(imm["participant"], w["participant"].astype(np.int64))
            and np.array_equal(imm["segment"], w["segment"].astype(np.int64))
            and np.array_equal(imm["start_s"], w["start_s"]),
            "immutable_split_and_scaling metadata != windows.npz")
    for s in ("train", "validation", "test"):
        require(np.array_equal(np.sort(imm[f"{s}_indices"]), np.flatnonzero(w["split"] == s)),
                f"immutable {s}_indices do not point to split == {s}")
    passed.append("immutable split indices")

    # test arrays
    ti = t["test_indices"]
    require(np.array_equal(ti, imm["test_indices"]), "test_indices differ between npz files")
    require(np.array_equal(t["mask_test"], np.isfinite(t["X_test_raw"])), "mask_test != isfinite(X_test_raw)")
    require(np.array_equal(t["mask_test"], w["mask"][ti]), "mask_test != windows.mask[test_indices]")
    require(np.allclose(t["X_test_raw"][t["mask_test"]], w["X"][ti][w["mask"][ti]], rtol=0, atol=0),
            "X_test_raw != windows.X[test_indices]")
    require(np.array_equal(t["participant_test"], w["participant"][ti].astype(np.int64))
            and np.array_equal(t["segment_test"], w["segment"][ti].astype(np.int64))
            and np.array_equal(t["start_s_test"], w["start_s"][ti]), "test metadata != windows.npz")
    for m in MODEL_KEYS:
        require(np.all(np.isfinite(t[RECON_ARRAY[m]])), f"{RECON_ARRAY[m]} has non-finite values")
    order = np.lexsort((t["start_s_test"], t["segment_test"], t["participant_test"]))
    require(np.array_equal(order, np.arange(len(ti))), "test arrays not ordered by participant, segment, start")
    passed.append("test arrays match windows.npz")

    # per-participant RMSE against the saved CSV
    for m in MODEL_KEYS:
        model, seed = CSV_MODEL[m]
        ours = participant_rmse(t[RECON_ARRAY[m]], t["X_test_raw"], t["mask_test"], t["participant_test"])
        sub = held[(held.model == model) & (held.seed == seed) & (held.split == "test")]
        require(len(sub) == len(ours), f"heldout CSV has {len(sub)} rows for {model}/{seed}")
        for row in sub.itertuples():
            p = int(row.participant)
            rows = t["participant_test"] == p
            require(abs(ours[p] - row.rmse_raw_pupil_units) < 1e-6,
                    f"{m} P{p}: recomputed RMSE {ours[p]} != CSV {row.rmse_raw_pupil_units}")
            require(int(rows.sum()) == row.windows and int(t["mask_test"][rows].sum()) == row.observed_positions,
                    f"{m} P{p}: window/position counts differ from CSV")
        macro = float(np.mean(list(ours.values())))
        csv_macro = float(emp.loc[emp.model == CSV_EMPIRICAL_MODEL[m], "test_rmse"].iloc[0])
        require(abs(macro - csv_macro) < 1e-6, f"{m}: macro {macro} != empirical_results.csv {csv_macro}")
    passed.append("per-participant and macro RMSE match saved CSVs")

    # retention counts across files
    thresholds = {int(k): int(v) for k, v in cfg["attrition_thresholds_min_bins"].items()}
    require(thresholds[80] == cfg["selection_min_observed_bins"], "80% threshold != selection_min_observed_bins")
    require(np.array_equal(cand["retained_at_80_percent"].to_numpy(),
                           (cand["observed_bins"] >= cfg["selection_min_observed_bins"]).to_numpy()),
            "retained_at_80_percent != observed_bins >= cutoff")
    require(np.allclose(cand["coverage"], cand["observed_bins"] / cfg["window_positions"]),
            "coverage != observed_bins / positions")
    for pct, min_bins in thresholds.items():
        for s in ("train", "validation", "test"):
            counts = cand[(cand.split == s) & (cand.observed_bins >= min_bins)].groupby("participant").size()
            expected = att.set_index("participant")[f"{s}_windows_{pct}"]
            got = counts.reindex(expected.index, fill_value=0)
            require(np.array_equal(got.to_numpy(), expected.to_numpy()),
                    f"attrition {s}_windows_{pct} disagrees with candidate_windows.csv")
    require(np.array_equal(att[[f"{s}_windows_80" for s in ("train", "validation", "test")]].sum(axis=1),
                           att["total_windows_80"]), "attrition total_windows_80 != sum of splits")
    man_counts = man.groupby(["participant", "segment"]).size()
    cand_counts = cand[cand.retained_at_80_percent].groupby(["participant", "segment"]).size()
    require(man_counts.equals(cand_counts), "window_manifest counts != retained candidates")
    passed.append("retention counts agree across candidate, manifest, attrition")

    # recording audit identities
    a = aud
    require((a.native_full_16s_windows == a.boundary_purge_discarded_16s_windows
             + a.candidate_16s_windows_inside_purge).all(), "audit: native != boundary + candidate")
    require((a.candidate_16s_windows_inside_purge == a.coverage_discarded_16s_windows_at_80
             + a.windows_ge_80_percent).all(), "audit: candidate != coverage_discarded + ge80")
    per_rec = cand.groupby(["participant", "segment"]).agg(
        n=("observed_bins", "size"),
        ge80=("observed_bins", lambda v: int((v >= thresholds[80]).sum())),
        ge90=("observed_bins", lambda v: int((v >= thresholds[90]).sum())),
        ge95=("observed_bins", lambda v: int((v >= thresholds[95]).sum())),
        ge100=("observed_bins", lambda v: int((v >= thresholds[100]).sum())),
    )
    ai = a.set_index(["participant", "segment"]).loc[per_rec.index]
    require(len(a) == len(per_rec) == 45, "audit and candidate recordings differ")
    for ours, theirs in (("n", "candidate_16s_windows_inside_purge"), ("ge80", "windows_ge_80_percent"),
                         ("ge90", "windows_ge_90_percent"), ("ge95", "windows_ge_95_percent"),
                         ("ge100", "windows_fully_observed")):
        require(np.array_equal(per_rec[ours].to_numpy(), ai[theirs].to_numpy()),
                f"audit {theirs} disagrees with candidate_windows.csv")
    passed.append("recording audit identities and per-recording counts")
    return passed


# ---------------------------------------------------------------------------
# Analyses
# ---------------------------------------------------------------------------
def r(x, nd):
    """Round a scalar to nd decimals as a plain float."""
    return float(round(float(x), nd))


def time_axis(cfg: dict) -> np.ndarray:
    bin_s = cfg["bin_width_samples"] / cfg["sampling_frequency_hz"]
    return (np.arange(cfg["window_positions"]) + 0.5) * bin_s


def analysis_retention(d: dict) -> dict:
    cand = d["data/candidate_windows.csv"]
    att = d["data/participant_attrition.csv"]
    aud = d["data/recording_audit.csv"]
    cfg = d["config"]
    positions = int(cfg["window_positions"])
    cutoff = int(cfg["selection_min_observed_bins"])
    thresholds = {str(k): int(v) for k, v in cfg["attrition_thresholds_min_bins"].items()}
    pcts = sorted(thresholds, key=int)
    run_split = {int(k): v for k, v in cfg["split_by_run"].items()}

    by_pr = []
    for row in aud.sort_values(["participant", "segment"]).itertuples():
        sub = cand[(cand.participant == row.participant) & (cand.segment == row.segment)]
        retained_by = {p: int((sub.observed_bins >= thresholds[p]).sum()) for p in pcts}
        by_pr.append({
            "participant": int(row.participant), "segment": int(row.segment),
            "split": run_split[int(row.segment)], "candidate": int(len(sub)),
            "retained": int(sub.retained_at_80_percent.sum()),
            "dropped": int(len(sub) - sub.retained_at_80_percent.sum()),
            "retained_by_threshold": retained_by,
        })

    edges = list(range(0, positions + 1, HIST_BIN_WIDTH))
    require(cutoff in edges, "coverage cutoff does not fall on a histogram edge")
    hist = []
    for lo, hi in zip(edges[:-1], edges[1:]):
        last = hi == positions
        inbin = (cand.observed_bins >= lo) & ((cand.observed_bins <= hi) if last else (cand.observed_bins < hi))
        hist.append({"bin_lo": lo, "bin_hi": hi, "cov_lo": r(lo / positions, 4), "cov_hi": r(hi / positions, 4),
                     "retained": int((inbin & cand.retained_at_80_percent).sum()),
                     "dropped": int((inbin & ~cand.retained_at_80_percent).sum())})
    require(sum(h["retained"] + h["dropped"] for h in hist) == len(cand), "histogram does not cover all candidates")

    def concentration(df):
        counts = df[df.retained_at_80_percent].groupby("participant").size()
        counts = counts[counts > 0]
        ordered = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))
        total = sum(v for _, v in ordered)
        cum = np.cumsum([v for _, v in ordered]) / total
        return {"order": [int(p) for p, _ in ordered], "counts": [int(v) for _, v in ordered],
                "cum_share": [r(c, 4) for c in cum], "total": int(total)}

    conc = concentration(cand)
    k = min(TOP_K, len(conc["order"]))
    conc.update({"top_k": k, "top_k_share": conc["cum_share"][k - 1],
                 "k_for_half": int(np.argmax(np.array(conc["cum_share"]) >= 0.5) + 1),
                 "by_split": {s: concentration(cand[cand.split == s]) for s in ("train", "validation", "test")}})

    recordings = [{
        "participant": int(x.participant), "segment": int(x.segment), "split": x.split,
        "native_windows": int(x.native_full_16s_windows),
        "boundary_discarded": int(x.boundary_purge_discarded_16s_windows),
        "coverage_discarded": int(x.coverage_discarded_16s_windows_at_80),
        "retained": int(x.windows_ge_80_percent),
        "native_invalid_fraction": r(x.native_invalid_fraction, 4),
    } for x in aud.sort_values(["participant", "segment"]).itertuples()]

    thr = []
    for p in pcts:
        by_split = {s: int(att[f"{s}_windows_{p}"].sum()) for s in ("train", "validation", "test")}
        per_part = att[[f"{s}_windows_{p}" for s in ("train", "validation", "test")]].sum(axis=1)
        thr.append({"pct": int(p), "min_bins": thresholds[p], "windows": int(sum(by_split.values())),
                    "participants": int((per_part > 0).sum()), "by_split": by_split})

    participants = []
    for x in att.sort_values("participant").itertuples():
        participants.append({
            "participant": int(x.participant),
            "retained": {s: int(getattr(x, f"{s}_windows_80")) for s in ("train", "validation", "test")},
            "total_retained": int(x.total_windows_80),
            "zero_retained": bool(x.total_windows_80 == 0),
        })

    return {
        "schema_version": SCHEMA_VERSION,
        "cutoff": {"min_observed_bins": cutoff, "positions": positions, "coverage": r(cutoff / positions, 4)},
        "thresholds_min_bins": thresholds,
        "by_participant_run": by_pr,
        "participants": participants,
        "coverage_hist": hist,
        "concentration": conc,
        "recordings": recordings,
        "thresholds": thr,
        "totals": {
            "candidates": int(len(cand)),
            "retained": int(cand.retained_at_80_percent.sum()),
            "dropped": int((~cand.retained_at_80_percent).sum()),
            "native_windows": int(aud.native_full_16s_windows.sum()),
            "boundary_discarded": int(aud.boundary_purge_discarded_16s_windows.sum()),
            "coverage_discarded": int(aud.coverage_discarded_16s_windows_at_80.sum()),
            "recordings": int(len(aud)),
            "participants_total": int(len(att)),
            "participants_retained": int((att.total_windows_80 > 0).sum()),
            "participants_zero_retained": [int(p) for p in att.loc[att.total_windows_80 == 0, "participant"]],
        },
    }


def analysis_patterns(d: dict) -> dict:
    ppca = d["verified_results/model_ppca.npz"]
    imm = d["verified_results/immutable_split_and_scaling.npz"]
    gm, gsd = float(imm["global_mean"]), float(imm["global_sd"])
    t = time_axis(d["config"])
    mean_raw = ppca["mean"] * gsd + gm
    load_raw = ppca["loading"] * gsd
    norms = np.linalg.norm(load_raw, axis=0)
    cos = (load_raw.T @ load_raw) / np.outer(norms, norms)
    stats = []
    for k in range(load_raw.shape[1]):
        col = load_raw[:, k]
        stats.append({"k": k + 1, "norm": r(norms[k], 1), "min": r(col.min(), 1), "t_min": r(t[col.argmin()], 2),
                      "max": r(col.max(), 1), "t_max": r(t[col.argmax()], 2),
                      "mean": r(col.mean(), 1)})
    return {
        "schema_version": SCHEMA_VERSION,
        "units": UNITS,
        "t_s": [r(v, 2) for v in t],
        "mean_raw": [r(v, 1) for v in mean_raw],
        "loading_raw": [[r(v, 1) for v in row] for row in load_raw],
        "noise_sd_raw": r(np.sqrt(float(ppca["sigma2"])) * gsd, 1),
        "loading_stats": stats,
        "loading_cosine": [[r(v, 4) for v in row] for row in cos],
        "scaling": {"global_mean": r(gm, 4), "global_sd": r(gsd, 4),
                    "source": "verified_results/immutable_split_and_scaling.npz",
                    "note": "PPCA parameters are saved in training-standardized units; "
                            "mean_raw = mean * global_sd + global_mean, loading_raw = loading * global_sd."},
        "basis": "saved basis, no rotation, reordering or sign change",
    }


def analysis_latents(d: dict) -> dict:
    t = d["verified_results/test_reconstructions_and_latents.npz"]
    z = t["posterior_mean_ppca"]
    zsd = np.sqrt(np.stack([np.diag(c) for c in t["posterior_covariance_ppca"]]))
    part = t["participant_test"]
    ids, counts = np.unique(part, return_counts=True)
    flagged = {int(p) for p, n in zip(ids, counts) if n < FLAG_MIN}
    keep = ~np.isin(part, list(flagged))
    rng = np.random.default_rng(RNG_SEED)
    perms = [rng.permutation(part) for _ in range(PERMUTATIONS)]
    eta = []
    for k in range(z.shape[1]):
        null = np.array([eta_squared(z[:, k], pp) for pp in perms])
        eta.append({"k": k + 1, "observed": r(eta_squared(z[:, k], part), 4),
                    "perm_median": r(np.median(null), 4), "perm_p95": r(np.quantile(null, 0.95), 4),
                    "excluding_flagged": r(eta_squared(z[keep, k], part[keep]), 4)})
    points = [{"i": i, "participant": int(part[i]), "segment": int(t["segment_test"][i]),
               "start_s": r(t["start_s_test"][i], 1), "z": [r(v, 4) for v in z[i]],
               "z_sd": [r(v, 4) for v in zsd[i]]} for i in range(len(part))]
    return {
        "schema_version": SCHEMA_VERSION,
        "latent": "posterior_mean_ppca (saved basis, test windows only)",
        "points": points,
        "participants": [{"participant": int(p), "n_test": int(n), "flag_small": int(p) in flagged}
                         for p, n in zip(ids, counts)],
        "eta2": eta,
        "flag_min": FLAG_MIN, "permutations": PERMUTATIONS, "rng_seed": RNG_SEED,
        "n_windows": int(len(part)), "n_participants": int(len(ids)),
    }


def analysis_participant_error(d: dict, macro: dict) -> dict:
    t = d["verified_results/test_reconstructions_and_latents.npz"]
    w = d["data/windows.npz"]
    att = d["data/participant_attrition.csv"].set_index("participant")
    per = {m: participant_rmse(t[RECON_ARRAY[m]], t["X_test_raw"], t["mask_test"], t["participant_test"])
           for m in MODEL_KEYS}
    train_part = w["participant"][w["split"] == "train"]
    rows = []
    for p in sorted(per["ppca"]):
        tw = int(att.loc[p, "train_windows_80"])
        require(tw == int((train_part == p).sum()), f"P{p}: attrition train windows != windows.npz")
        sel = t["participant_test"] == p
        rm = {m: r(per[m][p], 3) for m in MODEL_KEYS}
        seeds = [per[f"vae_seed{s}"][p] for s in VAE_SEEDS]
        rm.update({"vae_mean": r(np.mean(seeds), 3), "vae_min": r(min(seeds), 3), "vae_max": r(max(seeds), 3)})
        rows.append({"participant": int(p), "train_windows": tw, "test_windows": int(sel.sum()),
                     "observed_positions": int(t["mask_test"][sel].sum()), "zero_train": tw == 0, "rmse": rm})
    return {
        "schema_version": SCHEMA_VERSION,
        "units": UNITS,
        "metric": "participant-level observed-input reconstruction RMSE (test run)",
        "rows": rows,
        "macro": {"masked_rank4": r(macro["masked_rank4"], 3), "ppca": r(macro["ppca"], 3),
                  "vae_seed17": r(macro["vae_seed17"], 3), "vae_seed29": r(macro["vae_seed29"], 3),
                  "vae_seed43": r(macro["vae_seed43"], 3), "vae_seed_mean": r(macro["vae_seed_mean"], 3)},
        "n_zero_train": int(sum(x["zero_train"] for x in rows)),
    }


def analysis_windows(d: dict) -> dict:
    t = d["verified_results/test_reconstructions_and_latents.npz"]
    x, mask = t["X_test_raw"], t["mask_test"]
    windows = []
    for i in range(x.shape[0]):
        obs = mask[i]
        windows.append({
            "i": i, "test_index": int(t["test_indices"][i]), "participant": int(t["participant_test"][i]),
            "segment": int(t["segment_test"][i]), "start_s": r(t["start_s_test"][i], 1),
            "coverage": r(obs.mean(), 4),
            "raw": [r(v, 1) if o else None for v, o in zip(x[i], obs)],
            "gaps": gap_runs(obs),
            "recon": {m: [r(v, 1) for v in t[RECON_ARRAY[m]][i]] for m in MODEL_KEYS},
            "rmse_observed": {m: r(np.sqrt(np.mean((t[RECON_ARRAY[m]][i][obs] - x[i][obs]) ** 2)), 3)
                              for m in MODEL_KEYS},
        })
    return {"schema_version": SCHEMA_VERSION, "units": UNITS, "t_s": [r(v, 2) for v in time_axis(d["config"])],
            "models": list(MODEL_KEYS), "windows": windows}


def analysis_summary(d: dict, macro: dict) -> dict:
    w = d["data/windows.npz"]
    t = d["verified_results/test_reconstructions_and_latents.npz"]
    cand = d["data/candidate_windows.csv"]
    splits = {}
    for s in ("train", "validation", "test"):
        sel = w["split"] == s
        splits[s] = {"windows": int(sel.sum()), "participants": int(len(np.unique(w["participant"][sel]))),
                     "observed_positions": int(w["mask"][sel].sum())}
    run_split = {v: int(k) for k, v in d["config"]["split_by_run"].items()}
    for s in splits:
        splits[s]["run"] = run_split[s]
    return {
        "schema_version": SCHEMA_VERSION,
        "units": UNITS,
        "candidate_windows": int(len(cand)),
        "retained_windows": int(w["X"].shape[0]),
        "participants_source": int(len(d["data/participant_attrition.csv"])),
        "participants_retained": int(len(np.unique(w["participant"]))),
        "participants_test": int(len(np.unique(t["participant_test"]))),
        "splits": splits,
        "window_seconds": r(d["config"]["window_length_seconds"], 1),
        "window_positions": int(d["config"]["window_positions"]),
        "test_macro_rmse": {"masked_rank4": r(macro["masked_rank4"], 3), "ppca": r(macro["ppca"], 3),
                            "vae_seed_mean": r(macro["vae_seed_mean"], 3)},
    }


# ---------------------------------------------------------------------------
# Output
# ---------------------------------------------------------------------------
def dumps(obj) -> str:
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), allow_nan=False, ensure_ascii=False) + "\n"


def run(team_repo: Path, out: Path, skip_provenance: bool = False, allow_commit_mismatch: bool = False) -> int:
    team_repo = team_repo.resolve()
    out = out.resolve()
    require(not str(out).startswith(str(team_repo) + "/") and out != team_repo,
            "output directory must not be inside the team repository")
    if skip_provenance:
        commit, hashes = "UNVERIFIED", {rel: sha256_file(team_repo / rel) for rel in INPUT_FILES}
        print("WARNING: provenance checks skipped", file=sys.stderr)
    else:
        commit = verify_git(team_repo, allow_commit_mismatch)
        hashes = verify_checksums(team_repo)
    print(f"[ok] provenance: commit {commit}")

    d = load_inputs(team_repo)
    print(f"[ok] schemas: {len(CSV_SCHEMAS)} CSV, {len(NPZ_SCHEMAS)} NPZ")
    records, macro = reproduce(d)
    for rec in records:
        print(f"[ok] reproduce {rec['check']}: {rec['computed']} (expected {rec['expected']})")
    passed = cross_check(d)
    for p in passed:
        print(f"[ok] cross-check: {p}")

    outputs = {
        "summary.json": analysis_summary(d, macro),
        "retention.json": analysis_retention(d),
        "ppca_patterns.json": analysis_patterns(d),
        "latents.json": analysis_latents(d),
        "participant_error.json": analysis_participant_error(d, macro),
        "windows_test.json": analysis_windows(d),
    }
    outputs["provenance.json"] = {
        "schema_version": SCHEMA_VERSION,
        "team_repo": TEAM_REPO_URL,
        "commit": commit,
        "pinned_commit": PINNED_COMMIT,
        "provenance_verified": not skip_provenance,
        "input_sha256": hashes,
        "extract_script_sha256": sha256_file(Path(__file__)),
        "versions": {"python": platform.python_version(), "numpy": np.__version__, "pandas": pd.__version__},
        "reproduction": records,
        "cross_checks": passed,
        "settings": {"top_k": TOP_K, "flag_min": FLAG_MIN, "permutations": PERMUTATIONS,
                     "rng_seed": RNG_SEED, "hist_bin_width": HIST_BIN_WIDTH},
    }
    out.mkdir(parents=True, exist_ok=True)
    for name, obj in outputs.items():
        (out / name).write_text(dumps(obj), encoding="utf-8")
        print(f"[write] {out / name}")
    return 0


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--team-repo", required=True, type=Path)
    ap.add_argument("--out", required=True, type=Path)
    ap.add_argument("--allow-commit-mismatch", action="store_true")
    ap.add_argument("--skip-provenance-checks", action="store_true",
                    help="testing only: skip git and checksum verification")
    args = ap.parse_args(argv)
    try:
        return run(args.team_repo, args.out, args.skip_provenance_checks, args.allow_commit_mismatch)
    except CheckError as e:
        print(f"CHECK FAILED: {e}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
