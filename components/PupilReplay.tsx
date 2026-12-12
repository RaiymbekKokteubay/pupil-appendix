"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fmt, fmtInt } from "@/lib/plot";

interface Props {
  /** Bin centres in seconds. */
  t: number[];
  /** Recorded value per bin, null where the recording is missing. */
  raw: (number | null)[];
  /** Missing runs as [start, end) bin indices. */
  gaps: [number, number][];
  seconds: number;
}

// Drawing constants (SVG user units), not data.
const VB_W = 1000;
const VB_H = 300;
const PAD = 14;
const EYE = 200;
const R_MAX = 88;

/**
 * Replays one recorded window in real time: a disc whose diameter is proportional to the recorded
 * value, next to the trace it came from. In missing bins the disc is not drawn.
 */
export default function PupilReplay({ t, raw, gaps, seconds }: Props) {
  const n = raw.length;
  const dt = seconds / n;
  const { lo, hi } = useMemo(() => {
    const seen = raw.filter((v): v is number => v !== null);
    return { lo: Math.min(...seen), hi: Math.max(...seen) };
  }, [raw]);

  const yOf = useCallback((v: number) => PAD + (1 - (v - lo) / (hi - lo)) * (VB_H - 2 * PAD), [lo, hi]);
  const xOf = useCallback((s: number) => (s / seconds) * VB_W, [seconds]);

  const path = useMemo(() => {
    let d = "";
    let pen = false;
    raw.forEach((v, i) => {
      if (v === null) {
        pen = false;
        return;
      }
      d += `${pen ? "L" : "M"}${xOf(t[i]).toFixed(1)},${yOf(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  }, [raw, t, xOf, yOf]);

  /** Recorded value at time tau, interpolated between bin centres; null inside a missing bin. */
  const valueAt = useCallback(
    (tau: number): number | null => {
      const bin = Math.min(n - 1, Math.max(0, Math.floor(tau / dt)));
      const here = raw[bin];
      if (here === null) return null;
      const p = tau / dt - 0.5;
      const i0 = Math.min(n - 1, Math.max(0, Math.floor(p)));
      const i1 = Math.min(n - 1, i0 + 1);
      const a = raw[i0];
      const b = raw[i1];
      if (a === null || b === null) return here;
      const f = Math.min(1, Math.max(0, p - i0));
      return a + (b - a) * f;
    },
    [raw, n, dt],
  );

  const rootRef = useRef<HTMLDivElement>(null);
  const discRef = useRef<SVGCircleElement>(null);
  const ringRef = useRef<SVGCircleElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);
  const timeRef = useRef<HTMLSpanElement>(null);
  const valueRef = useRef<HTMLSpanElement>(null);
  const scrubRef = useRef<HTMLInputElement>(null);
  const tau = useRef(0);
  const [playing, setPlaying] = useState(false);

  const paint = useCallback(() => {
    const s = tau.current;
    const v = valueAt(s);
    const left = `${(s / seconds) * 100}%`;
    if (headRef.current) headRef.current.style.left = left;
    if (dotRef.current) {
      dotRef.current.style.left = left;
      dotRef.current.style.top = v === null ? "0" : `${(yOf(v) / VB_H) * 100}%`;
      dotRef.current.style.visibility = v === null ? "hidden" : "visible";
    }
    if (discRef.current) {
      discRef.current.setAttribute("r", v === null ? "0" : ((R_MAX * v) / hi).toFixed(2));
    }
    if (ringRef.current) ringRef.current.setAttribute("stroke-dasharray", v === null ? "5 7" : "none");
    if (timeRef.current) timeRef.current.textContent = `${fmt(s, 1)} s`;
    if (valueRef.current) valueRef.current.textContent = v === null ? "no reading" : fmtInt(Math.round(v));
    if (scrubRef.current && document.activeElement !== scrubRef.current) scrubRef.current.value = String(s);
  }, [valueAt, yOf, seconds, hi]);

  // Start playing unless the visitor asked for reduced motion.
  useEffect(() => {
    paint();
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(true);
  }, [paint]);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last: number | null = null;
    const step = (now: number) => {
      if (last !== null) tau.current = (tau.current + (now - last) / 1000) % seconds;
      last = now;
      // Skip the drawing work while the overview is not on screen.
      if (rootRef.current?.offsetParent) paint();
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [playing, paint, seconds]);

  const first = raw[0];

  return (
    <div className="replay" ref={rootRef}>
      <div className="replay-eye">
        <svg viewBox={`0 0 ${EYE} ${EYE}`} role="img" aria-label="Disc that grows and shrinks with the recorded pupil value">
          <circle ref={ringRef} cx={EYE / 2} cy={EYE / 2} r={R_MAX} fill="none" stroke="currentColor" strokeWidth="1.5" />
          <circle ref={discRef} cx={EYE / 2} cy={EYE / 2} r={first === null ? 0 : (R_MAX * first) / hi} fill="currentColor" />
        </svg>
      </div>

      <div className="replay-trace">
        <div className="replay-plot">
          <svg viewBox={`0 0 ${VB_W} ${VB_H}`} preserveAspectRatio="none" aria-hidden="true">
            {gaps.map(([a, b]) => (
              <rect key={a} className="replay-gap" x={xOf(a * dt)} width={xOf((b - a) * dt)} y={0} height={VB_H} />
            ))}
            <path d={path} className="replay-line" vectorEffect="non-scaling-stroke" />
          </svg>
          <div className="replay-head" ref={headRef} />
          <div className="replay-dot" ref={dotRef} />
          <span className="replay-y replay-y-hi">{fmtInt(Math.round(hi))}</span>
          <span className="replay-y replay-y-lo">{fmtInt(Math.round(lo))}</span>
        </div>
        <input
          ref={scrubRef}
          className="replay-scrub"
          type="range"
          min={0}
          max={seconds - dt / 2}
          step={dt / 2}
          defaultValue={0}
          aria-label="Time in window, seconds"
          onInput={(e) => {
            tau.current = Number(e.currentTarget.value);
            paint();
          }}
        />
        <div className="replay-bar">
          <button type="button" onClick={() => setPlaying((p) => !p)} aria-pressed={playing}>
            {playing ? "Pause" : "Play"}
          </button>
          <p className="replay-readout">
            <span className="replay-key">Time</span> <span ref={timeRef} className="replay-num">{fmt(0, 1)} s</span>
            <span className="replay-key">Recorded value</span>{" "}
            <span ref={valueRef} className="replay-num">
              {first === null ? "no reading" : fmtInt(Math.round(first))}
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
