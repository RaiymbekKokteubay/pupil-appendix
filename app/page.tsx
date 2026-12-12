import Footer from "@/components/sections/Footer";
import Header from "@/components/sections/Header";
import LatentMap from "@/components/sections/LatentMap";
import ParticipantError from "@/components/sections/ParticipantError";
import Patterns from "@/components/sections/Patterns";
import Retention from "@/components/sections/Retention";
import WindowExplorer from "@/components/sections/WindowExplorer";
import latents from "@/public/data/latents.json";
import participantError from "@/public/data/participant_error.json";
import patterns from "@/public/data/ppca_patterns.json";
import provenance from "@/public/data/provenance.json";
import retention from "@/public/data/retention.json";
import summary from "@/public/data/summary.json";
import type { Latents, ParticipantError as PE, Patterns as P, Provenance, Retention as R, Summary } from "@/lib/types";

// Small JSON files are embedded at build time; windows_test.json is fetched lazily by section E.
export default function Page() {
  const s = summary as Summary;
  return (
    <main>
      <Header summary={s} />
      <Retention data={retention as unknown as R} summary={s} />
      <Patterns data={patterns as unknown as P} summary={s} />
      <LatentMap data={latents as unknown as Latents} />
      <ParticipantError data={participantError as unknown as PE} summary={s} />
      <WindowExplorer />
      <Footer provenance={provenance as unknown as Provenance} />
    </main>
  );
}
