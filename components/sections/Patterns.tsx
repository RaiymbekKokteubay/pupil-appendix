"use client";

import * as Plot from "@observablehq/plot";
import { useCallback, useMemo, useState } from "react";
import PlotFigure from "@/components/charts/PlotFigure";
import { ChartBlock, DoesNotShow, Section, Source, Takeaway, Toggle } from "@/components/SectionParts";
import { base, fmt } from "@/lib/plot";
import type { Theme } from "@/lib/theme";
import type { Patterns as PatternsData, Summary } from "@/lib/types";

const Z_MIN = -2; // UI slider range in latent units; not data
const Z_MAX = 2;

export default function Patterns({ data, summary }: { data: PatternsData; summary: Summary }) {
  const K = data.loading_raw[0].length;
  const [scale, setScale] = useState<"independent" | "shared">("independent");
  const [k, setK] = useState(1);
  const [z, setZ] = useState(1);

  const curves = useMemo(
    () =>
      Array.from({ length: K }, (_, j) =>
        data.t_s.map((t, i) => ({ t, v: data.loading_raw[i][j], k: j + 1 })),
      ),
    [data, K],
  );
  const sharedDomain = useMemo(() => {
    const all = data.loading_raw.flat();
    return [Math.min(0, ...all), Math.max(0, ...all)];
  }, [data]);
  const xDomain = [0, summary.window_seconds];

  const renderMean = useCallback(
    (width: number, theme: Theme) =>
      Plot.plot({
        ...base(theme, width, 200),
        marginLeft: 52,
        x: { label: "Time in window (s)", domain: xDomain },
        y: { label: "Pupil (raw units)", grid: true, nice: true },
        marks: [
          Plot.line(data.t_s.map((t, i) => ({ t, v: data.mean_raw[i] })), {
            x: "t",
            y: "v",
            stroke: theme.ink,
            strokeWidth: 2,
          }),
          Plot.tip(
            data.t_s.map((t, i) => ({ t, v: data.mean_raw[i] })),
            Plot.pointerX({ x: "t", y: "v", title: (d: { t: number; v: number }) => `t = ${fmt(d.t, 2)} s\nmean ${fmt(d.v, 1)}` }),
          ),
        ],
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, summary],
  );

  const makeLoading = useCallback(
    (j: number) => (width: number, theme: Theme) =>
      Plot.plot({
        ...base(theme, width, 170),
        marginLeft: 52,
        x: { label: "Time (s)", domain: xDomain },
        y: {
          label: "Raw units per unit z",
          grid: true,
          ...(scale === "shared" ? { domain: sharedDomain } : { nice: true }),
        },
        marks: [
          Plot.ruleY([0], { stroke: theme.axis }),
          Plot.line(curves[j], { x: "t", y: "v", stroke: theme.series[0], strokeWidth: 2 }),
          Plot.tip(
            curves[j],
            Plot.pointerX({ x: "t", y: "v", title: (d: { t: number; v: number }) => `t = ${fmt(d.t, 2)} s\nloading ${fmt(d.v, 1)}` }),
          ),
        ],
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [curves, scale, sharedDomain, summary],
  );
  const loadingRenders = useMemo(() => curves.map((_, j) => makeLoading(j)), [curves, makeLoading]);

  const renderExplore = useCallback(
    (width: number, theme: Theme) => {
      const rows = data.t_s.map((t, i) => ({
        t,
        mean: data.mean_raw[i],
        shifted: data.mean_raw[i] + z * data.loading_raw[i][k - 1],
      }));
      return Plot.plot({
        ...base(theme, width, 240),
        marginLeft: 52,
        x: { label: "Time in window (s)", domain: xDomain },
        y: { label: "Pupil (raw units)", grid: true, nice: true },
        marks: [
          Plot.line(rows, { x: "t", y: "mean", stroke: theme.muted, strokeWidth: 1.5, strokeDasharray: "4,3" }),
          Plot.line(rows, { x: "t", y: "shifted", stroke: theme.series[0], strokeWidth: 2 }),
          Plot.tip(
            rows,
            Plot.pointerX({
              x: "t",
              y: "shifted",
              title: (d: (typeof rows)[number]) =>
                `t = ${fmt(d.t, 2)} s\nmean ${fmt(d.mean, 1)}\nmean + ${fmt(z, 1)}·loading ${k}: ${fmt(d.shifted, 1)}`,
            }),
          ),
        ],
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, k, z, summary],
  );

  return (
    <Section
      id="patterns"
      letter="B"
      title="PPCA patterns"
      question="What curve shapes does the fitted four-coordinate PPCA model combine to describe a window?"
    >
      <p className="lede">
        A window is described as the mean curve plus a weighted sum of {K} loading curves, where the weights are the
        window&apos;s coordinates z1–z{K}. The model was fitted on training-standardized values; the curves here are
        converted back to raw units with the training mean ({fmt(data.scaling.global_mean, 1)}) and standard deviation
        ({fmt(data.scaling.global_sd, 1)}). Residual noise SD: {fmt(data.noise_sd_raw, 1)} raw units per bin.
      </p>

      <ChartBlock title="B1. Mean curve">
        <PlotFigure render={renderMean} label="PPCA mean curve over the window" />
      </ChartBlock>

      <div className="controls">
        <Toggle
          label="Y-scale"
          value={scale}
          options={[
            { value: "independent", label: "Independent" },
            { value: "shared", label: "Shared" },
          ]}
          onChange={setScale}
        />
      </div>
      <div className="grid-2">
        {loadingRenders.map((r, j) => (
          <ChartBlock key={j} title={`B${j + 2}. Loading curve, coordinate ${j + 1}`}>
            <PlotFigure render={r} label={`Loading curve for coordinate ${j + 1}`} />
          </ChartBlock>
        ))}
      </div>

      <ChartBlock
        title={`B${K + 2}. Mean + z × loading`}
        note="Move the slider to see how one coordinate changes the reconstructed curve. Dashed: mean curve."
      >
        <div className="controls">
          <Toggle
            label="Coordinate"
            value={k}
            options={Array.from({ length: K }, (_, j) => ({ value: j + 1, label: `z${j + 1}` }))}
            onChange={setK}
          />
          <label className="slider">
            <span className="toggle-label">z = {fmt(z, 1)}</span>
            <input
              type="range"
              min={Z_MIN}
              max={Z_MAX}
              step={0.1}
              value={z}
              onChange={(e) => setZ(Number(e.target.value))}
              aria-label={`Value of coordinate z${k}`}
            />
          </label>
        </div>
        <PlotFigure render={renderExplore} label="Mean curve shifted by one coordinate times its loading" />
      </ChartBlock>

      <details className="details">
        <summary>Table: loading curve summaries and pairwise cosine similarity</summary>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Coordinate</th>
                <th className="num">Norm</th>
                <th className="num">Mean</th>
                <th className="num">Min (at s)</th>
                <th className="num">Max (at s)</th>
                {data.loading_stats.map((s) => (
                  <th key={s.k} className="num">
                    cos with {s.k}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.loading_stats.map((s, j) => (
                <tr key={s.k}>
                  <td>z{s.k}</td>
                  <td className="num">{fmt(s.norm, 1)}</td>
                  <td className="num">{fmt(s.mean, 1)}</td>
                  <td className="num">
                    {fmt(s.min, 1)} ({fmt(s.t_min, 2)})
                  </td>
                  <td className="num">
                    {fmt(s.max, 1)} ({fmt(s.t_max, 2)})
                  </td>
                  {data.loading_cosine[j].map((c, m) => (
                    <td key={m} className="num">
                      {fmt(c, 3)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="chart-note">
          Values in raw pupil units per unit of the coordinate. Non-zero off-diagonal cosines mean the saved loading
          curves are not orthogonal.
        </p>
      </details>

      <Takeaway id="B" />
      <DoesNotShow>
        a unique decomposition. PPCA coordinates are defined only up to rotation: a different, equally well-fitting
        basis would give different curves. This page shows the saved basis without rotation, reordering or sign
        changes. The curves describe the fitted model, not pupil physiology.
      </DoesNotShow>
      <Source>verified_results/model_ppca.npz, verified_results/immutable_split_and_scaling.npz.</Source>
    </Section>
  );
}
