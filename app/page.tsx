import { readFileSync } from "node:fs";
import { join } from "node:path";
import Footer from "@/components/sections/Footer";
import Header, { type ReplayWindow } from "@/components/sections/Header";
import LatentMap from "@/components/sections/LatentMap";
import ParticipantError from "@/components/sections/ParticipantError";
import Patterns from "@/components/sections/Patterns";
import Retention from "@/components/sections/Retention";
import WindowExplorer from "@/components/sections/WindowExplorer";
import Shell, { type ViewMeta } from "@/components/Shell";
import latents from "@/public/data/latents.json";
import participantError from "@/public/data/participant_error.json";
import patterns from "@/public/data/ppca_patterns.json";
import provenance from "@/public/data/provenance.json";
import retention from "@/public/data/retention.json";
import summary from "@/public/data/summary.json";
import type {
  Latents,
  ParticipantError as PE,
  Patterns as P,
  Provenance,
  Retention as R,
  Summary,
  WindowsTest,
} from "@/lib/types";

// Rail entries, in the order the views are rendered below.
const VIEWS: ViewMeta[] = [
  { id: "overview", label: "Overview", hint: "What this page is" },
  { id: "retention", letter: "A", label: "Retention", hint: "Who survives quality control" },
  { id: "patterns", letter: "B", label: "PPCA patterns", hint: "The four loading curves" },
  { id: "latents", letter: "C", label: "Latent map", hint: "Coordinates by participant" },
  { id: "error", letter: "D", label: "Error vs. training data", hint: "Test error per participant" },
  { id: "explorer", letter: "E", label: "Window explorer", hint: "Single test windows" },
  { id: "sources", label: "Sources", hint: "Data, credits, AI use" },
];

/**
 * The window replayed on the overview: the same one the PDF appendix uses for figure E
 * (figures/figures_meta.json). Read at build time, so only this one window is embedded in the page;
 * the full windows_test.json is still fetched lazily by section E.
 */
function loadReplay(): ReplayWindow {
  const root = process.cwd();
  const meta = JSON.parse(readFileSync(join(root, "figures/figures_meta.json"), "utf8")) as {
    window_E: number;
    window_rule: string;
  };
  const all = JSON.parse(readFileSync(join(root, "public/data/windows_test.json"), "utf8")) as WindowsTest;
  const w = all.windows.find((x) => x.i === meta.window_E) ?? all.windows[0];
  return {
    i: w.i,
    participant: w.participant,
    segment: w.segment,
    start_s: w.start_s,
    t_s: all.t_s,
    raw: w.raw,
    gaps: w.gaps,
    rule: w.i === meta.window_E ? meta.window_rule : "",
  };
}

// Small JSON files are embedded at build time; windows_test.json is fetched lazily by section E.
export default function Page() {
  const s = summary as Summary;
  const r = retention as unknown as R;
  return (
    <Shell
      views={VIEWS}
      deepLinkView="explorer"
      railNote={
        <>
          Data: StudyForrest, released under the PDDL. <a href="#sources">Sources and credits</a>
        </>
      }
    >
      <Header summary={s} cutoffCoverage={r.cutoff.coverage} replay={loadReplay()} />
      <Retention data={r} summary={s} />
      <Patterns data={patterns as unknown as P} summary={s} />
      <LatentMap data={latents as unknown as Latents} />
      <ParticipantError data={participantError as unknown as PE} summary={s} />
      <WindowExplorer />
      <Footer provenance={provenance as unknown as Provenance} />
    </Shell>
  );
}
