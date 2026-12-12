// Types mirroring the JSON written by extract/extract.py (SPEC section 3).

export type Split = "train" | "validation" | "test";
export type ModelKey = "masked_rank4" | "ppca" | "vae_seed17" | "vae_seed29" | "vae_seed43";

export interface Summary {
  schema_version: number;
  units: string;
  candidate_windows: number;
  retained_windows: number;
  participants_source: number;
  participants_retained: number;
  participants_test: number;
  splits: Record<Split, { windows: number; participants: number; observed_positions: number; run: number }>;
  window_seconds: number;
  window_positions: number;
  test_macro_rmse: { masked_rank4: number; ppca: number; vae_seed_mean: number };
}

export interface Concentration {
  order: number[];
  counts: number[];
  cum_share: number[];
  total: number;
}

export interface Retention {
  schema_version: number;
  cutoff: { min_observed_bins: number; positions: number; coverage: number };
  thresholds_min_bins: Record<string, number>;
  by_participant_run: {
    participant: number;
    segment: number;
    split: Split;
    candidate: number;
    retained: number;
    dropped: number;
    retained_by_threshold: Record<string, number>;
  }[];
  participants: {
    participant: number;
    retained: Record<Split, number>;
    total_retained: number;
    zero_retained: boolean;
  }[];
  coverage_hist: { bin_lo: number; bin_hi: number; cov_lo: number; cov_hi: number; retained: number; dropped: number }[];
  concentration: Concentration & {
    top_k: number;
    top_k_share: number;
    k_for_half: number;
    by_split: Record<Split, Concentration>;
  };
  recordings: {
    participant: number;
    segment: number;
    split: Split;
    native_windows: number;
    boundary_discarded: number;
    coverage_discarded: number;
    retained: number;
    native_invalid_fraction: number;
  }[];
  thresholds: { pct: number; min_bins: number; windows: number; participants: number; by_split: Record<Split, number> }[];
  totals: {
    candidates: number;
    retained: number;
    dropped: number;
    native_windows: number;
    boundary_discarded: number;
    coverage_discarded: number;
    recordings: number;
    participants_total: number;
    participants_retained: number;
    participants_zero_retained: number[];
  };
}

export interface Patterns {
  schema_version: number;
  units: string;
  t_s: number[];
  mean_raw: number[];
  loading_raw: number[][];
  noise_sd_raw: number;
  loading_stats: { k: number; norm: number; min: number; t_min: number; max: number; t_max: number; mean: number }[];
  loading_cosine: number[][];
  scaling: { global_mean: number; global_sd: number; source: string; note: string };
  basis: string;
}

export interface Latents {
  schema_version: number;
  latent: string;
  points: { i: number; participant: number; segment: number; start_s: number; z: number[]; z_sd: number[] }[];
  participants: { participant: number; n_test: number; flag_small: boolean }[];
  eta2: { k: number; observed: number; perm_median: number; perm_p95: number; excluding_flagged: number }[];
  flag_min: number;
  permutations: number;
  rng_seed: number;
  n_windows: number;
  n_participants: number;
}

export interface ParticipantError {
  schema_version: number;
  units: string;
  metric: string;
  rows: {
    participant: number;
    train_windows: number;
    test_windows: number;
    observed_positions: number;
    zero_train: boolean;
    rmse: Record<ModelKey | "vae_mean" | "vae_min" | "vae_max", number>;
  }[];
  macro: Record<ModelKey | "vae_seed_mean", number>;
  n_zero_train: number;
}

export interface TestWindow {
  i: number;
  test_index: number;
  participant: number;
  segment: number;
  start_s: number;
  coverage: number;
  raw: (number | null)[];
  gaps: [number, number][];
  recon: Record<ModelKey, number[]>;
  rmse_observed: Record<ModelKey, number>;
}

export interface WindowsTest {
  schema_version: number;
  units: string;
  t_s: number[];
  models: ModelKey[];
  windows: TestWindow[];
}

export interface Provenance {
  schema_version: number;
  team_repo: string;
  commit: string;
  pinned_commit: string;
  provenance_verified: boolean;
  input_sha256: Record<string, string>;
  extract_script_sha256: string;
  versions: Record<string, string>;
  reproduction: { check: string; expected: number; computed: number; pass: boolean }[];
  cross_checks: string[];
  settings: Record<string, number>;
}
