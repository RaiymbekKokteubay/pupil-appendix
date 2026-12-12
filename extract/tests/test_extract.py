"""Tests for extract.py (stdlib unittest only).

The team repository path comes from TEAM_REPO, defaulting to
~/Desktop/STAT4243_Final_Project. Tests that need it are skipped if it is missing.

Run: python -m unittest discover extract/tests
"""

from __future__ import annotations

import contextlib
import io
import json
import os
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import extract  # noqa: E402

TEAM_REPO = Path(os.environ.get("TEAM_REPO", "~/Desktop/STAT4243_Final_Project")).expanduser()
HAVE_REPO = (TEAM_REPO / "CHECKSUMS.sha256").is_file()
OUTPUT_FILES = ("summary.json", "retention.json", "ppca_patterns.json", "latents.json",
                "participant_error.json", "windows_test.json", "provenance.json")


def run_quiet(*args) -> tuple[int, str]:
    err = io.StringIO()
    with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(err):
        code = extract.main([str(a) for a in args])
    return code, err.getvalue()


def copy_inputs(dst: Path) -> None:
    for rel in (*extract.INPUT_FILES, "CHECKSUMS.sha256"):
        (dst / rel).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(TEAM_REPO / rel, dst / rel)


class TestStatistics(unittest.TestCase):
    def test_participant_macro_rmse_toy(self):
        x = np.array([[1.0, 2.0, np.nan], [0.0, 0.0, 0.0], [5.0, 5.0, 5.0]])
        mask = np.isfinite(x)
        recon = np.array([[2.0, 2.0, 9.0], [1.0, 1.0, 1.0], [5.0, 5.0, 8.0]])
        part = np.array([1, 1, 2])
        # P1 pools errors [1, 0, 1, 1, 1] -> sqrt(4/5); P2 errors [0, 0, 3] -> sqrt(3)
        per = extract.participant_rmse(recon, x, mask, part)
        self.assertAlmostEqual(per[1], np.sqrt(4 / 5))
        self.assertAlmostEqual(per[2], np.sqrt(3))
        self.assertAlmostEqual(extract.macro_rmse(recon, x, mask, part), (np.sqrt(4 / 5) + np.sqrt(3)) / 2)

    def test_eta_squared_toy(self):
        values = np.array([1.0, 3.0, 5.0, 7.0])
        groups = np.array([0, 0, 1, 1])
        # grand mean 4; group means 2, 6; SS_between = 2*4 + 2*4 = 16; SS_total = 9+1+1+9 = 20
        self.assertAlmostEqual(extract.eta_squared(values, groups), 0.8)
        self.assertAlmostEqual(extract.eta_squared(values, np.array([0, 1, 2, 3])), 1.0)
        self.assertAlmostEqual(extract.eta_squared(np.array([1.0, 2.0, 1.0, 2.0]), groups), 0.0)

    def test_gap_runs(self):
        m = np.array([True, False, False, True, True, False])
        self.assertEqual(extract.gap_runs(m), [[1, 3], [5, 6]])
        self.assertEqual(extract.gap_runs(np.ones(4, bool)), [])
        self.assertEqual(extract.gap_runs(np.zeros(3, bool)), [[0, 3]])


@unittest.skipUnless(HAVE_REPO, f"team repo not found at {TEAM_REPO}")
class TestOnTeamRepo(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.out = Path(cls.tmp.name) / "out1"
        code, err = run_quiet("--team-repo", TEAM_REPO, "--out", cls.out)
        assert code == 0, err
        cls.data = {f: json.loads((cls.out / f).read_text()) for f in OUTPUT_FILES}

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_reproduction_records_pass(self):
        recs = self.data["provenance.json"]["reproduction"]
        self.assertEqual({r["check"] for r in recs}, set(extract.EXPECTED))
        self.assertTrue(all(r["pass"] for r in recs))
        self.assertTrue(self.data["provenance.json"]["provenance_verified"])

    def test_deterministic_output(self):
        out2 = Path(self.tmp.name) / "out2"
        code, err = run_quiet("--team-repo", TEAM_REPO, "--out", out2)
        self.assertEqual(code, 0, err)
        for f in OUTPUT_FILES:
            self.assertEqual((self.out / f).read_bytes(), (out2 / f).read_bytes(), f)

    def test_schema_version_everywhere(self):
        for f, obj in self.data.items():
            self.assertEqual(obj["schema_version"], extract.SCHEMA_VERSION, f)

    def test_shapes(self):
        self.assertEqual(len(self.data["ppca_patterns.json"]["t_s"]), 160)
        self.assertEqual(len(self.data["ppca_patterns.json"]["loading_raw"]), 160)
        self.assertTrue(all(len(row) == 4 for row in self.data["ppca_patterns.json"]["loading_raw"]))
        self.assertEqual(len(self.data["latents.json"]["points"]), 272)
        self.assertEqual(len(self.data["participant_error.json"]["rows"]), 12)
        wins = self.data["windows_test.json"]["windows"]
        self.assertEqual(len(wins), 272)
        for w in wins:
            self.assertEqual(len(w["raw"]), 160)
            for m in extract.MODEL_KEYS:
                self.assertEqual(len(w["recon"][m]), 160)
        ret = self.data["retention.json"]
        self.assertEqual(len(ret["by_participant_run"]), 45)
        self.assertEqual(sum(h["retained"] + h["dropped"] for h in ret["coverage_hist"]),
                         ret["totals"]["candidates"])

    def test_gaps_match_nulls(self):
        for w in self.data["windows_test.json"]["windows"]:
            nulls = {j for j, v in enumerate(w["raw"]) if v is None}
            gap_bins = {j for a, b in w["gaps"] for j in range(a, b)}
            self.assertEqual(nulls, gap_bins)

    def test_units_guard(self):
        """Fields that must be raw pupil units cannot look standardized (|x| < 5)."""
        p = self.data["ppca_patterns.json"]
        self.assertTrue(all(v > 5 for v in p["mean_raw"]))
        self.assertGreater(p["noise_sd_raw"], 5)
        for w in self.data["windows_test.json"]["windows"]:
            self.assertTrue(all(v > 5 for v in w["raw"] if v is not None))
            for m in extract.MODEL_KEYS:
                self.assertTrue(all(abs(v) > 5 for v in w["recon"][m]))
        for row in self.data["participant_error.json"]["rows"]:
            self.assertTrue(all(v > 5 for v in row["rmse"].values()))

    def test_no_standardized_fields(self):
        for f in ("participant_error.json", "windows_test.json", "summary.json"):
            self.assertNotIn("standardized", (self.out / f).read_text(), f)

    def test_tampered_copy_fails(self):
        with tempfile.TemporaryDirectory() as td:
            repo = Path(td) / "repo"
            copy_inputs(repo)
            rel = "verified_results/test_reconstructions_and_latents.npz"
            with np.load(repo / rel, allow_pickle=False) as z:
                arrays = {k: z[k] for k in z.files}
            arrays["reconstruction_ppca_raw"] = arrays["reconstruction_ppca_raw"] + 50.0
            with open(repo / rel, "wb") as f:
                np.savez(f, **arrays)
            out = Path(td) / "out"
            # Default run: not a git repo / checksum differs -> fails before reproduction.
            code, err = run_quiet("--team-repo", repo, "--out", out)
            self.assertEqual(code, 1)
            self.assertIn("CHECK FAILED", err)
            # Skipping provenance: the reproduction check itself must fail.
            code, err = run_quiet("--team-repo", repo, "--out", out, "--skip-provenance-checks")
            self.assertEqual(code, 1)
            self.assertIn("rmse_ppca", err)
            self.assertFalse(out.exists(), "nothing may be written when a check fails")

    def test_checksum_mismatch_fails(self):
        with tempfile.TemporaryDirectory() as td:
            repo = Path(td) / "repo"
            copy_inputs(repo)
            with open(repo / "data/participant_attrition.csv", "a") as f:
                f.write("\n")
            with self.assertRaises(extract.CheckError) as ctx:
                extract.verify_checksums(repo)
            self.assertIn("participant_attrition.csv", str(ctx.exception))

    def test_refuses_output_inside_team_repo(self):
        code, err = run_quiet("--team-repo", TEAM_REPO, "--out", TEAM_REPO / "public_data_should_not_exist")
        self.assertEqual(code, 1)
        self.assertFalse((TEAM_REPO / "public_data_should_not_exist").exists())


if __name__ == "__main__":
    unittest.main()
