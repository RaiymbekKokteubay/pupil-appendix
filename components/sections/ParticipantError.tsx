"use client";

import * as Plot from "@observablehq/plot";
import { useCallback, useMemo, useState } from "react";
import PlotFigure from "@/components/charts/PlotFigure";
import { ChartBlock, DoesNotShow, Section, Source, Takeaway, Toggle } from "@/components/SectionParts";
import { base, fmt, fmtInt } from "@/lib/plot";
import { MODEL_LABEL, modelColor, type Theme } from "@/lib/theme";
import type { ParticipantError as PEData, Summary } from "@/lib/types";

type Row = PEData["rows"][number];
type Series = "masked_rank4" | "ppca" | "vae";
const SERIES: Series[] = ["masked_rank4", "ppca", "vae"];
const SYMBOL: Record<Series, string> = { ppca: "circle", vae: "square", masked_rank4: "triangle" };
const DX: Record<Series, number> = { masked_rank4: -7, ppca: 0, vae: 7 }; // pixel dodge only
const DY: Record<Series, number> = { masked_rank4: -6, ppca: 3, vae: 0 };

export default function ParticipantError({ data, summary }: { data: PEData; summary: Summary }) {
  const runs = summary.splits;
  const [shown, setShown] = useState<Record<Series, boolean>>({ masked_rank4: true, ppca: true, vae: true });
  const [vaeView, setVaeView] = useState<"mean" | "seeds">("mean");
  const rows = data.rows;
  const seeds = useMemo(
    () => (Object.keys(data.macro).filter((k) => /^vae_seed\d+$/.test(k)) as (keyof Row["rmse"])[]).sort(),
    [data],
  );
  const zero = rows.filter((r) => r.zero_train);

  const valueOf = (r: Row, s: Series) => (s === "vae" ? r.rmse.vae_mean : r.rmse[s]);
  const tip = useCallback(
    (r: Row) =>
      `P${r.participant}: ${r.train_windows} training, ${r.test_windows} test windows (${fmtInt(r.observed_positions)} observed bins)\n` +
      `Masked rank four ${fmt(r.rmse.masked_rank4, 1)}\nPPCA ${fmt(r.rmse.ppca, 1)}\n` +
      seeds.map((s) => `${MODEL_LABEL[s]} ${fmt(r.rmse[s], 1)}`).join("\n"),
    [seeds],
  );

  const renderScatter = useCallback(
    (width: number, theme: Theme) => {
      const active = SERIES.filter((s) => shown[s]);
      const marks: Plot.Markish[] = [];
      if (zero.length) {
        marks.push(
          Plot.rect([0], { x1: (d: number) => d - 1.5, x2: (d: number) => d + 1.5, fill: theme.gap }),
          Plot.text([0], {
            x: (d: number) => d,
            text: () => "no training windows",
            frameAnchor: "bottom",
            dy: -4,
            fill: theme.ink2,
            fontSize: 10,
          }),
        );
      }
      if (shown.vae) {
        if (vaeView === "mean") {
          marks.push(
            Plot.ruleX(rows, {
              x: "train_windows",
              y1: (r: Row) => r.rmse.vae_min,
              y2: (r: Row) => r.rmse.vae_max,
              stroke: modelColor(theme, "vae"),
              strokeWidth: 2,
              dx: DX.vae,
            }),
          );
        } else {
          seeds.forEach((s) =>
            marks.push(
              Plot.dot(rows, {
                x: "train_windows",
                y: (r: Row) => r.rmse[s],
                symbol: "square",
                r: 3,
                stroke: modelColor(theme, "vae"),
                fill: "none",
                dx: DX.vae,
              }),
            ),
          );
        }
      }
      for (const s of active) {
        if (s === "vae" && vaeView === "seeds") continue;
        marks.push(
          Plot.dot(rows, {
            x: "train_windows",
            y: (r: Row) => valueOf(r, s),
            symbol: SYMBOL[s],
            r: 4.5,
            fill: modelColor(theme, s),
            stroke: theme.surface,
            strokeWidth: 1,
            dx: DX[s],
          }),
        );
      }
      marks.push(
        Plot.text(zero, {
          x: "train_windows",
          y: (r: Row) => r.rmse.ppca,
          text: (r: Row) => (width < 560 ? `P${r.participant}` : `P${r.participant} (${r.test_windows} test win.)`),
          textAnchor: "end",
          dx: -14,
          fill: theme.ink,
        }),
        Plot.tip(rows, Plot.pointer({ x: "train_windows", y: (r: Row) => r.rmse.ppca, title: tip })),
      );
      const maxX = Math.max(...rows.map((r) => r.train_windows));
      return Plot.plot({
        ...base(theme, width, 320),
        marginLeft: 52,
        x: { label: `Retained training windows (run ${runs.train.run})`, domain: [-16, maxX + 3], ticks: 5 },
        y: { label: `Test RMSE (raw pupil units)`, grid: true, nice: true, zero: false },
        symbol: { domain: ["circle", "square", "triangle"], range: ["circle", "square", "triangle"] },
        marks,
      });
    },
    [rows, shown, vaeView, seeds, zero, tip, runs],
  );

  const renderDots = useCallback(
    (width: number, theme: Theme) => {
      const order = [...rows].sort((a, b) => a.rmse.ppca - b.rmse.ppca).map((r) => `P${r.participant}`);
      const long = rows.flatMap((r) =>
        SERIES.filter((s) => shown[s]).map((s) => ({ p: `P${r.participant}`, s, v: valueOf(r, s), r })),
      );
      return Plot.plot({
        ...base(theme, width, 40 + order.length * 26),
        marginLeft: 48,
        y: { domain: order, label: null, tickSize: 0 },
        x: { label: "Test RMSE (raw pupil units)", grid: true, nice: true },
        marks: [
          Plot.ruleY(order, { x1: 0, stroke: theme.grid }),
          Plot.ruleY(
            rows.filter(() => shown.vae),
            {
              y: (r: Row) => `P${r.participant}`,
              x1: (r: Row) => r.rmse.vae_min,
              x2: (r: Row) => r.rmse.vae_max,
              stroke: modelColor(theme, "vae"),
              strokeWidth: 2,
            },
          ),
          ...SERIES.filter((s) => shown[s]).map((s) =>
            Plot.dot(
              long.filter((d) => d.s === s),
              {
                y: "p",
                x: "v",
                symbol: SYMBOL[s],
                fill: modelColor(theme, s),
                stroke: theme.surface,
                r: 4.5,
                dy: DY[s],
              },
            ),
          ),
          Plot.tip(long, Plot.pointer({ y: "p", x: "v", title: (d: (typeof long)[number]) => tip(d.r) })),
        ],
        symbol: { domain: ["circle", "square", "triangle"], range: ["circle", "square", "triangle"] },
      });
    },
    [rows, shown, tip],
  );

  return (
    <Section
      id="error"
      letter="D"
      title="Test error vs. training data per participant"
      question="Does a participant's test error track how many of their windows were in training?"
    >
      <p className="lede">
        The split is by film run (train = run {runs.train.run}, validation = run {runs.validation.run}, test = run{" "}
        {runs.test.run}), not by participant. Of the{" "}
        {rows.length} test participants, {data.n_zero_train} had no retained training windows (
        {zero.map((r) => `P${r.participant}: ${r.test_windows} test window${r.test_windows === 1 ? "" : "s"}`).join("; ")}
        ). Each participant&apos;s RMSE pools squared error over all observed bins of their test windows; the
        participant-macro average is masked rank four {fmt(data.macro.masked_rank4, 3)}, PPCA {fmt(data.macro.ppca, 3)},
        VAE seed mean {fmt(data.macro.vae_seed_mean, 3)} (raw pupil units).
      </p>

      <div className="controls">
        <div className="chips" role="group" aria-label="Models shown">
          <span className="toggle-label">Models:</span>
          {SERIES.map((s) => (
            <button
              key={s}
              type="button"
              className={shown[s] ? "chip on" : "chip"}
              aria-pressed={shown[s]}
              onClick={() => setShown((x) => ({ ...x, [s]: !x[s] }))}
            >
              <span className={`sym sym-${s}`} aria-hidden="true" /> {MODEL_LABEL[s]}
            </button>
          ))}
        </div>
        <Toggle
          label="VAE"
          value={vaeView}
          options={[
            { value: "mean", label: "Seed mean + range" },
            { value: "seeds", label: "Each seed" },
          ]}
          onChange={setVaeView}
        />
      </div>

      <div className="grid-2">
        <ChartBlock
          title="D1. Test RMSE against training windows"
          note="Markers are offset a few pixels horizontally so models do not overlap; x values are exact."
        >
          <PlotFigure render={renderScatter} label="Scatter of per-participant test RMSE against training windows" />
        </ChartBlock>
        <ChartBlock title="D2. Models side by side, sorted by PPCA error">
          <PlotFigure render={renderDots} label="Dot plot of per-participant test RMSE by model" />
        </ChartBlock>
      </div>

      <details className="details">
        <summary>Table: per-participant test RMSE</summary>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Participant</th>
                <th className="num">Train win.</th>
                <th className="num">Test win.</th>
                <th className="num">Masked rank four</th>
                <th className="num">PPCA</th>
                {seeds.map((s) => (
                  <th key={s} className="num">
                    {MODEL_LABEL[s]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.participant}>
                  <td>
                    P{r.participant}
                    {r.zero_train ? " (no training)" : ""}
                  </td>
                  <td className="num">{r.train_windows}</td>
                  <td className="num">{r.test_windows}</td>
                  <td className="num">{fmt(r.rmse.masked_rank4, 1)}</td>
                  <td className="num">{fmt(r.rmse.ppca, 1)}</td>
                  {seeds.map((s) => (
                    <td key={s} className="num">
                      {fmt(r.rmse[s], 1)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <Takeaway id="D" />
      <DoesNotShow>
        a test on unseen participants. Only {data.n_zero_train} participants lack training windows, one with a single test
        window, so no comparison between groups is possible. Training-window counts also reflect each participant&apos;s
        data quality. Errors are measured on observed bins that the models also received as input, so this is
        reconstruction, not prediction of hidden values.
      </DoesNotShow>
      <Source>
        verified_results/test_reconstructions_and_latents.npz (recomputed), cross-checked against
        verified_results/heldout_perparticipant_rmse.csv; data/participant_attrition.csv.
      </Source>
    </Section>
  );
}
