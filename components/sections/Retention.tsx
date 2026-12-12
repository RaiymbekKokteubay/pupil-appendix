"use client";

import * as Plot from "@observablehq/plot";
import { useCallback, useMemo, useState } from "react";
import PlotFigure from "@/components/charts/PlotFigure";
import { ChartBlock, DoesNotShow, Section, Source, Takeaway, Toggle } from "@/components/SectionParts";
import { base, fmtInt, fmtPct } from "@/lib/plot";
import type { Theme } from "@/lib/theme";
import type { Retention as RetentionData, Split, Summary } from "@/lib/types";

const SPLIT_LABEL: Record<Split, string> = { train: "train", validation: "validation", test: "test" };

export default function Retention({ data, summary }: { data: RetentionData; summary: Summary }) {
  const runs = new Set(data.by_participant_run.map((r) => r.segment)).size;
  const binPct = Math.round(((data.coverage_hist[0].bin_hi - data.coverage_hist[0].bin_lo) / data.cutoff.positions) * 100);
  const pcts = useMemo(() => Object.keys(data.thresholds_min_bins).sort((a, b) => +a - +b), [data]);
  const cutoffPct = useMemo(
    () => pcts.find((p) => data.thresholds_min_bins[p] === data.cutoff.min_observed_bins) ?? pcts[0],
    [pcts, data],
  );
  const [pct, setPct] = useState(cutoffPct);
  const [mode, setMode] = useState<"count" | "share">("count");
  const [concSplit, setConcSplit] = useState<"all" | Split>("all");
  const minBins = data.thresholds_min_bins[pct];
  const positions = data.cutoff.positions;
  const participants = useMemo(() => data.participants.map((p) => `P${p.participant}`), [data]);

  const barRows = useMemo(
    () =>
      data.by_participant_run.flatMap((r) => {
        const kept = r.retained_by_threshold[pct];
        const run = `Run ${r.segment}|${SPLIT_LABEL[r.split]}`;
        const p = `P${r.participant}`;
        return [
          { p, run, status: "Retained", n: kept, total: r.candidate },
          { p, run, status: "Dropped", n: r.candidate - kept, total: r.candidate },
        ];
      }),
    [data, pct],
  );

  const renderBars = useCallback(
    (width: number, theme: Theme) => {
      const share = mode === "share";
      return Plot.plot({
        ...base(theme, width, 40 + participants.length * 22),
        marginLeft: 44,
        marginTop: 28,
        fx: { label: null, padding: 0.08, tickFormat: (v: string) => (width < 560 ? v.split("|")[0] : v.replace("|", " (") + ")") },
        y: { domain: participants, label: null, tickSize: 0 },
        x: share
          ? { label: "Share of candidates", percent: true, grid: true, ticks: 3 }
          : { label: "Candidate windows", grid: true, ticks: 3 },
        color: { domain: ["Retained", "Dropped"], range: [theme.series[0], theme.neutral], legend: true },
        marks: [
          Plot.barX(barRows, {
            ...Plot.stackX({ offset: share ? "normalize" : undefined, order: ["Retained", "Dropped"] }, {
              x: "n",
              y: "p",
              fx: "run",
              fill: "status",
              inset: 1,
            }),
            title: (d: (typeof barRows)[number]) =>
              `${d.p}, ${d.run.replace("|", " (")})\n${d.status}: ${d.n} of ${d.total} candidate windows`,
            tip: true,
          }),
          Plot.ruleX([0], { stroke: theme.axis }),
        ],
      });
    },
    [barRows, mode, participants],
  );

  const renderHist = useCallback(
    (width: number, theme: Theme) => {
      const rows = data.coverage_hist.flatMap((h) => {
        const kept = h.bin_lo >= minBins;
        const total = h.retained + h.dropped;
        return [{ ...h, n: total, status: kept ? "Retained" : "Dropped" }];
      });
      const cut = minBins / positions;
      return Plot.plot({
        ...base(theme, width, 240),
        marginLeft: 48,
        x: { label: `Observed coverage of the ${summary.window_seconds} s window (%)`, percent: true, domain: [0, 100] },
        y: { label: "Candidate windows", grid: true },
        color: { domain: ["Retained", "Dropped"], range: [theme.series[0], theme.neutral] },
        marks: [
          Plot.rectY(rows, {
            x1: "cov_lo",
            x2: "cov_hi",
            y: "n",
            fill: "status",
            inset: 1,
            title: (d: (typeof rows)[number]) =>
              `${fmtPct(d.cov_lo)}–${fmtPct(d.cov_hi)} coverage\n${d.n} candidate windows (${d.status.toLowerCase()})`,
            tip: true,
          }),
          Plot.ruleX([cut], { stroke: theme.ink, strokeDasharray: "4,3" }),
          Plot.text([cut], {
            x: (d: number) => d,
            frameAnchor: "top",
            text: () => `≥ ${pct}% kept`,
            textAnchor: "end",
            dx: -4,
            dy: 4,
            fill: theme.ink,
          }),
          Plot.ruleY([0], { stroke: theme.axis }),
        ],
      });
    },
    [data, minBins, positions, pct, summary],
  );

  const conc = concSplit === "all" ? data.concentration : data.concentration.by_split[concSplit];
  const k = data.concentration.top_k;
  const renderConc = useCallback(
    (width: number, theme: Theme) => {
      const pts = [{ rank: 0, share: 0, p: "", n: 0 }].concat(
        conc.order.map((p, i) => ({ rank: i + 1, share: conc.cum_share[i], p: `P${p}`, n: conc.counts[i] })),
      );
      const kPoint = pts[Math.min(k, pts.length - 1)];
      return Plot.plot({
        ...base(theme, width, 240),
        marginLeft: 48,
        x: { label: "Participants, ranked by retained windows", domain: [0, conc.order.length], ticks: conc.order.length },
        y: { label: "Cumulative share of retained windows (%)", percent: true, domain: [0, 100], grid: true },
        marks: [
          Plot.line(pts, { x: "rank", y: "share", curve: "step-after", stroke: theme.series[0], strokeWidth: 2 }),
          Plot.dot(pts.slice(1), {
            x: "rank",
            y: "share",
            r: 4,
            fill: theme.series[0],
            stroke: theme.surface,
            title: (d: (typeof pts)[number]) =>
              `Rank ${d.rank}: ${d.p} (${d.n} windows)\nCumulative share ${fmtPct(d.share, 1)}`,
            tip: true,
          }),
          Plot.text([kPoint], {
            x: "rank",
            y: "share",
            text: () => `top ${k}: ${fmtPct(kPoint.share)}`,
            dx: 8,
            dy: 10,
            textAnchor: "start",
            fill: theme.ink,
          }),
          Plot.ruleY([0], { stroke: theme.axis }),
        ],
      });
    },
    [conc, k],
  );

  const t = data.totals;
  const thr = data.thresholds.find((x) => String(x.pct) === pct)!;

  return (
    <Section
      id="retention"
      letter="A"
      title="Retention after quality control"
      question="Which participants and runs supply the windows that survive the coverage cutoff?"
    >
      <p className="lede">
        {fmtInt(t.native_windows)} full {summary.window_seconds} s windows were cut from {t.recordings} recordings (
        {t.participants_total} participants × {runs} runs). {fmtInt(t.boundary_discarded)} fell in the trimmed
        recording edges, leaving {fmtInt(t.candidates)} candidates. At the {cutoffPct}% coverage cutoff,{" "}
        {fmtInt(t.retained)} were retained and {fmtInt(t.coverage_discarded)} dropped.{" "}
        {t.participants_zero_retained.length > 0 ? (
          <>
            Participants {t.participants_zero_retained.map((p) => `P${p}`).join(" and ")} have no retained
            windows, leaving {t.participants_retained} of {t.participants_total}.
          </>
        ) : null}
      </p>

      <div className="controls">
        <Toggle
          label="Coverage threshold"
          value={pct}
          options={pcts.map((p) => ({ value: p, label: `${p}%${p === cutoffPct ? " (used)" : ""}` }))}
          onChange={setPct}
        />
        <Toggle
          label="Show"
          value={mode}
          options={[
            { value: "count", label: "Counts" },
            { value: "share", label: "Share" },
          ]}
          onChange={setMode}
        />
      </div>
      {pct !== cutoffPct ? (
        <p className="chart-note">
          Sensitivity view: the models were fit at {cutoffPct}%. At {pct}% ({thr.min_bins} of {positions} bins),{" "}
          {fmtInt(thr.windows)} windows from {thr.participants} participants would remain (train{" "}
          {thr.by_split.train}, validation {thr.by_split.validation}, test {thr.by_split.test}).
        </p>
      ) : null}

      <ChartBlock title="A1. Retained and dropped candidate windows, by participant and run">
        <PlotFigure render={renderBars} label="Stacked bars of retained and dropped windows per participant and run" />
      </ChartBlock>

      <div className="grid-2">
        <ChartBlock title="A2. Coverage of all candidate windows" note={`Each bar spans ${binPct} percentage points of coverage.`}>
          <PlotFigure render={renderHist} label="Histogram of observed coverage with the cutoff marked" />
        </ChartBlock>
        <ChartBlock title="A3. How concentrated are the retained windows?">
          <Toggle
            label="Split"
            value={concSplit}
            options={[
              { value: "all", label: "All" },
              { value: "train", label: "Train" },
              { value: "validation", label: "Validation" },
              { value: "test", label: "Test" },
            ]}
            onChange={setConcSplit}
          />
          <PlotFigure render={renderConc} label="Cumulative share of retained windows by participant rank" />
        </ChartBlock>
      </div>

      <details className="details">
        <summary>Table: windows per recording ({t.recordings} recordings)</summary>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Participant</th>
                <th>Run</th>
                <th className="num">Full windows</th>
                <th className="num">Edge-trimmed</th>
                <th className="num">Below cutoff</th>
                <th className="num">Retained</th>
                <th className="num">Invalid samples</th>
              </tr>
            </thead>
            <tbody>
              {data.recordings.map((r) => (
                <tr key={`${r.participant}-${r.segment}`}>
                  <td>P{r.participant}</td>
                  <td>
                    {r.segment} ({r.split})
                  </td>
                  <td className="num">{r.native_windows}</td>
                  <td className="num">{r.boundary_discarded}</td>
                  <td className="num">{r.coverage_discarded}</td>
                  <td className="num">{r.retained}</td>
                  <td className="num">{fmtPct(r.native_invalid_fraction, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <details className="details">
        <summary>Table: threshold sensitivity</summary>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Threshold</th>
                <th className="num">Min. bins</th>
                <th className="num">Windows</th>
                <th className="num">Participants</th>
                <th className="num">Train</th>
                <th className="num">Validation</th>
                <th className="num">Test</th>
              </tr>
            </thead>
            <tbody>
              {data.thresholds.map((x) => (
                <tr key={x.pct}>
                  <td>
                    {x.pct}%{String(x.pct) === cutoffPct ? " (used)" : ""}
                  </td>
                  <td className="num">{x.min_bins}</td>
                  <td className="num">{fmtInt(x.windows)}</td>
                  <td className="num">{x.participants}</td>
                  <td className="num">{x.by_split.train}</td>
                  <td className="num">{x.by_split.validation}</td>
                  <td className="num">{x.by_split.test}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <Takeaway id="A" />
      <DoesNotShow>
        why particular recordings had poor coverage (equipment, blinks or behaviour), or whether the retained
        participants resemble the full StudyForrest sample. Windows within a participant and run are dependent, so
        window counts overstate the number of independent observations.
      </DoesNotShow>
      <Source>data/candidate_windows.csv, data/participant_attrition.csv, data/recording_audit.csv.</Source>
    </Section>
  );
}
