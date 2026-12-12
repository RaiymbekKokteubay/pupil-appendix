import { fmt, fmtInt } from "@/lib/plot";
import type { Summary } from "@/lib/types";

export default function Header({ summary }: { summary: Summary }) {
  const s = summary.splits;
  const tiles: { label: string; value: string; sub?: string }[] = [
    { label: "Candidate windows", value: fmtInt(summary.candidate_windows), sub: `${summary.window_seconds} s each` },
    { label: "Retained after QC", value: fmtInt(summary.retained_windows), sub: `${summary.participants_retained} of ${summary.participants_source} participants` },
    {
      label: "Train / validation / test",
      value: `${s.train.windows} / ${s.validation.windows} / ${s.test.windows}`,
      sub: `runs ${s.train.run} / ${s.validation.run} / ${s.test.run}`,
    },
    { label: "Test participants", value: String(summary.participants_test) },
  ];
  const rmse: { label: string; value: number }[] = [
    { label: "PPCA", value: summary.test_macro_rmse.ppca },
    { label: "Masked rank four", value: summary.test_macro_rmse.masked_rank4 },
    { label: "VAE (mean of seeds)", value: summary.test_macro_rmse.vae_seed_mean },
  ];
  return (
    <header className="page-head">
      <p className="eyebrow">STAT GU4243 · Individual interpretation appendix</p>
      <h1>Who is in the pupil benchmark, and what do its four PPCA coordinates describe?</h1>
      <p className="subtitle">
        A descriptive look at saved results from the team report <em>Evaluating Linear, Nonlinear, and Temporal Models of
        Partially Observed Pupil Dynamics</em>. No model was trained or refit for this page, and every number below is
        computed from files in the team repository.
      </p>
      <dl className="tiles">
        {tiles.map((t) => (
          <div key={t.label} className="tile">
            <dt>{t.label}</dt>
            <dd>
              <span className="tile-value">{t.value}</span>
              {t.sub ? <span className="tile-sub">{t.sub}</span> : null}
            </dd>
          </div>
        ))}
      </dl>
      <div className="rmse-strip">
        <span className="toggle-label">Test RMSE, participant-macro, raw pupil units:</span>
        {rmse.map((r) => (
          <span key={r.label} className="rmse-item">
            {r.label} <strong>{fmt(r.value, 3)}</strong>
          </span>
        ))}
      </div>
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
      <nav className="toc" aria-label="Sections">
        <a href="#retention">A · Retention</a>
        <a href="#patterns">B · PPCA patterns</a>
        <a href="#latents">C · Latent map</a>
        <a href="#error">D · Error vs. training data</a>
        <a href="#explorer">E · Window explorer</a>
      </nav>
    </header>
  );
}
