"use client";

import * as Plot from "@observablehq/plot";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import PlotFigure from "@/components/charts/PlotFigure";
import { ChartBlock, DoesNotShow, Section, Source, Takeaway, Toggle } from "@/components/SectionParts";
import { base, fmt, fmtPct } from "@/lib/plot";
import { MODEL_LABEL, modelColor, type Theme } from "@/lib/theme";
import type { ModelKey, TestWindow, WindowsTest } from "@/lib/types";

const DATA_URL = "data/windows_test.json";

function readHash(): number | null {
  const m = /window=(\d+)/.exec(window.location.hash);
  return m ? Number(m[1]) : null;
}

export default function WindowExplorer() {
  const ref = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<WindowsTest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [idx, setIdx] = useState(0);
  const [showPpca, setShowPpca] = useState(true);
  const [showVae, setShowVae] = useState(true);
  const [showRank4, setShowRank4] = useState(false);
  const [seed, setSeed] = useState<ModelKey>("vae_seed17");

  // Lazy-load the (larger) window data when the section approaches the viewport or a deep link asks for it.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let started = false;
    const load = () => {
      if (started) return;
      started = true;
      fetch(DATA_URL)
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json();
        })
        .then((d: WindowsTest) => setData(d))
        .catch((e: Error) => setError(e.message));
    };
    if (readHash() !== null) load();
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && load(), {
      rootMargin: "600px",
    });
    io.observe(el);
    const onHash = () => {
      const h = readHash();
      if (h !== null) {
        load();
        setIdx(h);
      }
    };
    onHash();
    window.addEventListener("hashchange", onHash);
    return () => {
      io.disconnect();
      window.removeEventListener("hashchange", onHash);
    };
  }, []);

  const n = data?.windows.length ?? 0;
  const safeIdx = n ? Math.min(Math.max(idx, 0), n - 1) : 0;
  const w: TestWindow | null = data ? data.windows[safeIdx] : null;
  const participants = useMemo(
    () => (data ? Array.from(new Set(data.windows.map((x) => x.participant))) : []),
    [data],
  );
  const inParticipant = useMemo(
    () => (data && w ? data.windows.filter((x) => x.participant === w.participant) : []),
    [data, w],
  );
  const seeds = useMemo(() => (data ? data.models.filter((m) => m.startsWith("vae_seed")) : []), [data]);

  const go = (i: number) => {
    if (!n) return;
    const j = (i + n) % n;
    setIdx(j);
    history.replaceState(null, "", `#window=${j}`);
  };

  const render = useCallback(
    (width: number, theme: Theme) => {
      if (!data || !w) return document.createElement("div");
      const t = data.t_s;
      const dt = t[1] - t[0];
      const observed = w.raw.map((v) => v !== null);
      const nearGap = observed.map((o, i) => !o || observed[i - 1] === false || observed[i + 1] === false);
      const models: ModelKey[] = [
        ...(showRank4 ? (["masked_rank4"] as ModelKey[]) : []),
        ...(showVae ? [seed] : []),
        ...(showPpca ? (["ppca"] as ModelKey[]) : []),
      ];
      const marks: Plot.Markish[] = [
        Plot.rect(w.gaps, {
          x1: (g: [number, number]) => t[g[0]] - dt / 2,
          x2: (g: [number, number]) => t[g[1] - 1] + dt / 2,
          fill: theme.gap,
        }),
      ];
      for (const m of models) {
        const rec = w.recon[m];
        const color = modelColor(theme, m);
        marks.push(
          Plot.lineY(rec, {
            x: (_: number, i: number) => t[i],
            y: (v: number, i: number) => (nearGap[i] ? v : NaN),
            stroke: color,
            strokeWidth: 1.5,
            strokeDasharray: "3,3",
            strokeOpacity: 0.7,
          }),
          Plot.lineY(rec, {
            x: (_: number, i: number) => t[i],
            y: (v: number, i: number) => (observed[i] ? v : NaN),
            stroke: color,
            strokeWidth: 2,
          }),
        );
      }
      marks.push(
        Plot.lineY(w.raw, {
          x: (_: number | null, i: number) => t[i],
          y: (v: number | null) => (v === null ? NaN : v),
          stroke: theme.ink,
          strokeWidth: 2,
        }),
      );
      const rows = t.map((ti, i) => ({ t: ti, raw: w.raw[i], i }));
      marks.push(
        Plot.tip(
          rows,
          Plot.pointerX({
            x: "t",
            y: (d: (typeof rows)[number]) => d.raw ?? w.recon.ppca[d.i],
            title: (d: (typeof rows)[number]) =>
              [`t = ${fmt(d.t, 2)} s`, d.raw === null ? "Recorded: missing" : `Recorded ${fmt(d.raw, 1)}`]
                .concat(models.map((m) => `${MODEL_LABEL[m]} ${fmt(w.recon[m][d.i], 1)}${d.raw === null ? " (not scored)" : ""}`))
                .join("\n"),
          }),
        ),
      );
      return Plot.plot({
        ...base(theme, width, 320),
        marginLeft: 52,
        x: { label: "Time in window (s)", domain: [0, t[t.length - 1] + dt / 2] },
        y: { label: "Pupil (raw units)", grid: true, nice: true },
        marks,
      });
    },
    [data, w, showPpca, showVae, showRank4, seed],
  );

  return (
    <Section
      id="explorer"
      letter="E"
      title="Window explorer"
      question="What do individual test windows and their reconstructions look like?"
    >
      <div ref={ref}>
        {error ? <p className="chart-note">Could not load window data ({error}).</p> : null}
        {!data && !error ? <p className="chart-note">Loading window data…</p> : null}
        {data && w ? (
          <>
            <div className="controls">
              <label className="select">
                <span className="toggle-label">Participant</span>
                <select
                  value={w.participant}
                  onChange={(e) => go(data.windows.find((x) => x.participant === Number(e.target.value))!.i)}
                >
                  {participants.map((p) => (
                    <option key={p} value={p}>
                      P{p} ({data.windows.filter((x) => x.participant === p).length} windows)
                    </option>
                  ))}
                </select>
              </label>
              <label className="select">
                <span className="toggle-label">Window</span>
                <select value={w.i} onChange={(e) => go(Number(e.target.value))}>
                  {inParticipant.map((x) => (
                    <option key={x.i} value={x.i}>
                      #{x.i}: run {x.segment}, start {fmt(x.start_s, 0)} s, coverage {fmtPct(x.coverage)}
                    </option>
                  ))}
                </select>
              </label>
              <div className="toggle">
                <button type="button" onClick={() => go(safeIdx - 1)} aria-label="Previous window">
                  ← Prev
                </button>
                <button type="button" onClick={() => go(safeIdx + 1)} aria-label="Next window">
                  Next →
                </button>
              </div>
            </div>
            <div className="controls">
              <div className="chips" role="group" aria-label="Reconstructions shown">
                <span className="toggle-label">Overlay:</span>
                {(
                  [
                    ["ppca", showPpca, setShowPpca],
                    ["vae", showVae, setShowVae],
                    ["masked_rank4", showRank4, setShowRank4],
                  ] as const
                ).map(([k, on, set]) => (
                  <button
                    key={k}
                    type="button"
                    className={on ? "chip on" : "chip"}
                    aria-pressed={on}
                    onClick={() => set(!on)}
                  >
                    <span className={`line-swatch ls-${k}`} aria-hidden="true" /> {MODEL_LABEL[k]}
                  </button>
                ))}
              </div>
              <Toggle
                label="VAE seed"
                value={seed}
                options={seeds.map((s) => ({ value: s, label: s.replace("vae_seed", "") }))}
                onChange={setSeed}
              />
            </div>

            <ChartBlock
              title={`E1. Test window #${w.i}: P${w.participant}, run ${w.segment}, start ${fmt(w.start_s, 0)} s, coverage ${fmtPct(w.coverage)}`}
              note={
                <>
                  <span className="line-swatch ls-raw" aria-hidden="true" /> recorded trace (breaks at missing bins).
                  Shaded: missing bins. Solid: reconstruction on observed bins (scored). Dashed: reconstruction inside
                  gaps (never scored).
                </>
              }
            >
              <PlotFigure render={render} label={`Recorded trace and reconstructions for test window ${w.i}`} />
            </ChartBlock>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Model</th>
                    <th className="num">Observed-bin RMSE</th>
                  </tr>
                </thead>
                <tbody>
                  {data.models.map((m) => (
                    <tr key={m}>
                      <td>{MODEL_LABEL[m]}</td>
                      <td className="num">{fmt(w.rmse_observed[m], 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </div>

      <Takeaway id="E" />
      <DoesNotShow>
        how well the models fill gaps. The dashed segments were never scored, and the models received this window&apos;s
        observed bins as input. One window does not represent a participant or a model.
      </DoesNotShow>
      <Source>verified_results/test_reconstructions_and_latents.npz.</Source>
    </Section>
  );
}
