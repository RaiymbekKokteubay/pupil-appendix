"use client";

import * as Plot from "@observablehq/plot";
import { useCallback, useMemo, useState } from "react";
import PlotFigure from "@/components/charts/PlotFigure";
import { ChartBlock, DoesNotShow, Section, Source, Takeaway, Toggle } from "@/components/SectionParts";
import { base, fmt } from "@/lib/plot";
import type { Theme } from "@/lib/theme";
import type { Latents } from "@/lib/types";

const MAX_HIGHLIGHT = 3; // categorical slots that validate all-pairs

type Pt = Latents["points"][number];

/** The shell switches to the explorer view on this hash, and the explorer selects the window. */
function openWindow(i: number) {
  window.location.hash = `window=${i}`;
}

export default function LatentMap({ data }: { data: Latents }) {
  const K = data.eta2.length;
  const [kx, setKx] = useState(1);
  const [ky, setKy] = useState(2);
  const [kStrip, setKStrip] = useState(1);
  const [highlight, setHighlight] = useState<number[]>([]);
  const flagged = useMemo(
    () => new Set(data.participants.filter((p) => p.flag_small).map((p) => p.participant)),
    [data],
  );
  const order = useMemo(() => data.participants.map((p) => `P${p.participant}${flagged.has(p.participant) ? "*" : ""}`), [data, flagged]);
  const label = useCallback((p: number) => `P${p}${flagged.has(p) ? "*" : ""}`, [flagged]);

  const toggleHighlight = (p: number) =>
    setHighlight((h) => (h.includes(p) ? h.filter((x) => x !== p) : [...h, p].slice(-MAX_HIGHLIGHT)));

  // Color follows the participant (slot by order of selection), and fades everyone else.
  const colorOf = useCallback(
    (theme: Theme, p: number) => {
      const idx = highlight.indexOf(p);
      if (idx >= 0) return theme.series[idx];
      return highlight.length ? theme.neutral : theme.series[0];
    },
    [highlight],
  );

  const tipText = useCallback(
    (d: Pt) =>
      `${label(d.participant)}, run ${d.segment}, start ${fmt(d.start_s, 0)} s\n` +
      d.z.map((v, j) => `z${j + 1} = ${fmt(v, 2)} ± ${fmt(d.z_sd[j], 2)}`).join("\n") +
      "\nClick to open in the window explorer",
    [label],
  );

  const renderEta = useCallback(
    (width: number, theme: Theme) =>
      Plot.plot({
        ...base(theme, width, 220),
        marginLeft: 48,
        x: { label: null, domain: data.eta2.map((e) => `z${e.k}`) },
        y: { label: "η² (between / total)", domain: [0, 1], grid: true },
        marks: [
          Plot.barY(data.eta2, {
            x: (e: Latents["eta2"][number]) => `z${e.k}`,
            y: "observed",
            fill: theme.series[0],
            insetLeft: 18,
            insetRight: 18,
            title: (e: Latents["eta2"][number]) =>
              `z${e.k}: η² = ${fmt(e.observed, 3)}\nshuffled labels: median ${fmt(e.perm_median, 3)}, 95th pct. ${fmt(e.perm_p95, 3)}\nexcluding flagged participants: ${fmt(e.excluding_flagged, 3)}`,
            tip: true,
          }),
          Plot.tickY(data.eta2, {
            x: (e: Latents["eta2"][number]) => `z${e.k}`,
            y: "perm_p95",
            stroke: theme.ink,
            strokeWidth: 2,
            inset: 10,
          }),
          Plot.text(data.eta2, {
            x: (e: Latents["eta2"][number]) => `z${e.k}`,
            y: (e: Latents["eta2"][number]) => Math.max(e.observed, e.perm_p95),
            text: (e: Latents["eta2"][number]) => fmt(e.observed, 2),
            dy: -8,
            fill: theme.ink,
          }),
          Plot.ruleY([0], { stroke: theme.axis }),
        ],
      }),
    [data],
  );

  const renderStrip = useCallback(
    (width: number, theme: Theme) => {
      const ypos = new Map(data.participants.map((p, idx) => [p.participant, idx]));
      // Deterministic vertical jitter (golden-ratio sequence), purely visual.
      const jit = (i: number) => (((i * 0.6180339887) % 1) - 0.5) * 0.6;
      return Plot.plot({
        ...base(theme, width, 50 + order.length * 26),
        marginLeft: 48,
        y: {
          domain: [order.length - 0.5, -0.5],
          ticks: order.map((_, idx) => idx),
          tickFormat: (idx: number) => order[idx] ?? "",
          tickSize: 0,
          label: null,
        },
        x: { label: `z${kStrip} (posterior mean)`, grid: true },
        marks: [
          Plot.ruleX([0], { stroke: theme.axis }),
          Plot.dot(data.points, {
            x: (d: Pt) => d.z[kStrip - 1],
            y: (d: Pt) => (ypos.get(d.participant) ?? 0) + jit(d.i),
            r: 3,
            fill: (d: Pt) => (flagged.has(d.participant) ? "none" : colorOf(theme, d.participant)),
            stroke: (d: Pt) => (flagged.has(d.participant) ? theme.ink : "none"),
            fillOpacity: 0.7,
          }),
          Plot.tip(
            data.points,
            Plot.pointer({
              x: (d: Pt) => d.z[kStrip - 1],
              y: (d: Pt) => (ypos.get(d.participant) ?? 0) + jit(d.i),
              title: tipText,
            }),
          ),
        ],
      });
    },
    [data, kStrip, order, flagged, colorOf, tipText],
  );

  const renderScatter = useCallback(
    (width: number, theme: Theme) => {
      const sorted = [...data.points].sort(
        (a, b) => +highlight.includes(a.participant) - +highlight.includes(b.participant),
      );
      return Plot.plot({
        ...base(theme, width, Math.min(420, width)),
        marginLeft: 48,
        x: { label: `z${kx}`, grid: true },
        y: { label: `z${ky}`, grid: true },
        marks: [
          Plot.ruleX([0], { stroke: theme.axis }),
          Plot.ruleY([0], { stroke: theme.axis }),
          Plot.dot(sorted, {
            x: (d: Pt) => d.z[kx - 1],
            y: (d: Pt) => d.z[ky - 1],
            r: 4,
            fill: (d: Pt) => (flagged.has(d.participant) ? "none" : colorOf(theme, d.participant)),
            stroke: (d: Pt) => (flagged.has(d.participant) ? theme.ink : theme.surface),
            strokeWidth: 1,
            fillOpacity: (d: Pt) => (highlight.length && !highlight.includes(d.participant) ? 0.5 : 0.85),
          }),
          Plot.tip(sorted, Plot.pointer({ x: (d: Pt) => d.z[kx - 1], y: (d: Pt) => d.z[ky - 1], title: tipText })),
        ],
      });
    },
    [data, kx, ky, highlight, flagged, colorOf, tipText],
  );

  const onPlotClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const root = e.currentTarget.querySelector(".plot")?.firstElementChild as (Element & { value?: Pt | null }) | null;
    if (root?.value) openWindow(root.value.i);
  };

  const coordOptions = Array.from({ length: K }, (_, j) => ({ value: j + 1, label: `z${j + 1}` }));

  return (
    <Section
      id="latents"
      letter="C"
      title="Latent map"
      question="How do the test windows' PPCA coordinates vary between participants?"
    >
      <p className="lede">
        Each of the {data.n_windows} test windows has a posterior-mean coordinate vector (z1–z{K}) under the saved PPCA
        basis. η² is the between-participant sum of squares over the total sum of squares, per coordinate, across{" "}
        {data.n_participants} participants. Tick marks show the 95th percentile of η² after shuffling participant labels{" "}
        {data.permutations.toLocaleString("en-US")} times (seed {data.rng_seed}), which is how large η² gets by chance with
        these group sizes. Participants marked * have fewer than {data.flag_min} test windows and are drawn hollow.
      </p>

      <ChartBlock title="C1. Share of each coordinate's variance between participants">
        <PlotFigure render={renderEta} label="Bar chart of eta squared per coordinate with permutation reference" />
      </ChartBlock>
      <details className="details">
        <summary>Table: η² with shuffled-label reference and without flagged participants</summary>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Coordinate</th>
                <th className="num">η²</th>
                <th className="num">Shuffled median</th>
                <th className="num">Shuffled 95th pct.</th>
                <th className="num">η² without *</th>
              </tr>
            </thead>
            <tbody>
              {data.eta2.map((e) => (
                <tr key={e.k}>
                  <td>z{e.k}</td>
                  <td className="num">{fmt(e.observed, 4)}</td>
                  <td className="num">{fmt(e.perm_median, 4)}</td>
                  <td className="num">{fmt(e.perm_p95, 4)}</td>
                  <td className="num">{fmt(e.excluding_flagged, 4)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <div className="chips" role="group" aria-label="Highlight participants">
        <span className="toggle-label">Highlight up to {MAX_HIGHLIGHT}:</span>
        {data.participants.map((p) => (
          <button
            key={p.participant}
            type="button"
            className={highlight.includes(p.participant) ? "chip on" : "chip"}
            aria-pressed={highlight.includes(p.participant)}
            onClick={() => toggleHighlight(p.participant)}
            title={`${p.n_test} test windows`}
          >
            {label(p.participant)} <span className="chip-n">{p.n_test}</span>
          </button>
        ))}
        {highlight.length ? (
          <button type="button" className="chip clear" onClick={() => setHighlight([])}>
            Clear
          </button>
        ) : null}
      </div>
      {highlight.length ? (
        <p className="legend-line">
          {highlight.map((p, idx) => (
            <span key={p} className={`swatch s${idx + 1}`}>
              {label(p)}
            </span>
          ))}
        </p>
      ) : null}

      <div className="grid-2">
        <ChartBlock title="C2. Coordinates by participant">
          <Toggle label="Coordinate" value={kStrip} options={coordOptions} onChange={setKStrip} />
          <div onClick={onPlotClick} className="clickable">
            <PlotFigure render={renderStrip} label="Strip plot of one coordinate for each participant's test windows" />
          </div>
        </ChartBlock>
        <ChartBlock title="C3. Two coordinates at once" note="Hover for details; click a point to open that window in E.">
          <div className="controls">
            <Toggle label="x" value={kx} options={coordOptions} onChange={setKx} />
            <Toggle label="y" value={ky} options={coordOptions} onChange={setKy} />
          </div>
          <div onClick={onPlotClick} className="clickable">
            <PlotFigure render={renderScatter} label="Scatter of two PPCA coordinates for all test windows" />
          </div>
        </ChartBlock>
      </div>

      <Takeaway id="C" />
      <DoesNotShow>
        that any coordinate is a stable person-level trait. η² is computed within one film run and {data.n_participants}{" "}
        people, changes if the basis is rotated, and is inflated by chance with unequal, small groups (see the shuffled
        reference). The coordinates carry no physiological or psychological meaning here.
      </DoesNotShow>
      <Source>verified_results/test_reconstructions_and_latents.npz (posterior_mean_ppca, posterior_covariance_ppca).</Source>
    </Section>
  );
}
