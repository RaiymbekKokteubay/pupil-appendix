import PupilReplay from "@/components/PupilReplay";
import { fmt, fmtInt, fmtPct } from "@/lib/plot";
import type { Summary } from "@/lib/types";

export interface ReplayWindow {
  i: number;
  participant: number;
  segment: number;
  start_s: number;
  t_s: number[];
  raw: (number | null)[];
  gaps: [number, number][];
  /** How the window was picked (figures_meta.json), e.g. "median-coverage". */
  rule: string;
}

/** Overview: what the page is, one replayed window, and the benchmark's size at a glance. */
export default function Header({
  summary,
  cutoffCoverage,
  replay,
}: {
  summary: Summary;
  cutoffCoverage: number;
  replay: ReplayWindow;
}) {
  const s = summary.splits;
  const dropped = summary.candidate_windows - summary.retained_windows;
  const cutoff = fmtPct(cutoffCoverage);
  const runs = [s.train, s.validation, s.test];
  const runNames = ["train", "validation", "test"];
  const observed = replay.raw.filter((v) => v !== null).length;

  const rmse = [
    { key: "ppca", label: "PPCA", value: summary.test_macro_rmse.ppca },
    { key: "masked_rank4", label: "Masked rank four", value: summary.test_macro_rmse.masked_rank4 },
    { key: "vae", label: "VAE, mean of seeds", value: summary.test_macro_rmse.vae_seed_mean },
  ];
  const rmseMax = Math.max(...rmse.map((r) => r.value));

  return (
    <section id="overview" className="overview" aria-labelledby="overview-title">
      <h1 id="overview-title">Who is in the pupil benchmark, and what do its four PPCA coordinates describe?</h1>
      <p className="subtitle">
        A descriptive look at saved results from the team report <em>Evaluating Linear, Nonlinear, and Temporal Models of
        Partially Observed Pupil Dynamics</em>. No model was trained or refit for this page, and every number on it is
        computed from files in the team repository.
      </p>

      <figure className="replay-figure">
        <PupilReplay t={replay.t_s} raw={replay.raw} gaps={replay.gaps} seconds={summary.window_seconds} />
        <figcaption>
          <strong>One window of the benchmark, replayed in real time.</strong> Test window #{replay.i}: participant P
          {replay.participant}, film run {replay.segment}, starting {fmt(replay.start_s, 0)} s into the run. The
          disc&apos;s diameter is proportional to the recorded pupil value, which is in arbitrary units. The grey band
          marks bins with no reading; {observed} of {summary.window_positions} bins were recorded here.
          {replay.rule === "median-coverage"
            ? " This window was picked by rule: its coverage is the closest to the median of the test windows."
            : null}
        </figcaption>
      </figure>

      <div className="glance">
        <div className="glance-block">
          <h2 className="h-small">
            {fmtInt(summary.candidate_windows)} candidate windows, {fmtInt(summary.retained_windows)} kept
          </h2>
          <p className="chart-note">
            Each window is {summary.window_seconds} s long. A window is kept when at least {cutoff} of it was recorded.
            The kept windows come from {summary.participants_retained} of {summary.participants_source} participants;{" "}
            {summary.participants_test} of them appear in the test run.
          </p>
          <div className="strip" aria-hidden="true">
            {runs.map((r) => (
              <span key={r.run} className="strip-seg strip-kept" style={{ flexGrow: r.windows }}>
                {r.run}
              </span>
            ))}
            <span className="strip-seg strip-dropped" style={{ flexGrow: dropped }} />
          </div>
          <ul className="strip-key">
            {runs.map((r, j) => (
              <li key={r.run}>
                <span className="key-box key-kept" aria-hidden="true">
                  {r.run}
                </span>
                Film run {r.run}, {runNames[j]}
                <span className="key-n">{fmtInt(r.windows)}</span>
              </li>
            ))}
            <li>
              <span className="key-box key-dropped" aria-hidden="true" />
              Dropped, below {cutoff} coverage
              <span className="key-n">{fmtInt(dropped)}</span>
            </li>
          </ul>
        </div>

        <div className="glance-block">
          <h2 className="h-small">Test error of the three models</h2>
          <p className="chart-note">
            Root mean squared error, averaged equally over test participants, in raw pupil units. Lower is closer to the
            recording.
          </p>
          <ul className="rmse">
            {rmse.map((r) => (
              <li key={r.key}>
                <span className="rmse-label">{r.label}</span>
                <span className="rmse-track" aria-hidden="true">
                  <span className={`rmse-fill rmse-${r.key}`} style={{ width: `${(r.value / rmseMax) * 100}%` }} />
                </span>
                <span className="rmse-value">{fmt(r.value, 3)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <h2 className="h-small">Read these first</h2>
      <ul className="facts">
        <li>
          All pupil values and errors are in raw recorded (arbitrary) pupil units, not millimetres. The team
          report&apos;s simulation study uses standardized units and is not shown here.
        </li>
        <li>
          The data are split by film run (run {s.train.run} train, run {s.validation.run} validation, run {s.test.run}{" "}
          test), not by participant, so most test participants also appear in training.
        </li>
        <li>
          Test error is observed-input reconstruction: the models see a test window&apos;s observed bins and are scored on
          those same bins.
        </li>
        <li>Windows from the same participant and run are dependent; they are not independent observations.</li>
      </ul>

      <h2 className="h-small">Where each question is answered</h2>
      <dl className="routes">
        <div>
          <dt>Who does the benchmark represent after quality control?</dt>
          <dd>
            <a href="#retention">A, Retention</a>
            <a href="#error">D, Error vs. training data</a>
          </dd>
        </div>
        <div>
          <dt>What do the four PPCA coordinates describe?</dt>
          <dd>
            <a href="#patterns">B, PPCA patterns</a>
            <a href="#latents">C, Latent map</a>
          </dd>
        </div>
        <div>
          <dt>What does a single window look like?</dt>
          <dd>
            <a href="#explorer">E, Window explorer</a>
          </dd>
        </div>
      </dl>
    </section>
  );
}
