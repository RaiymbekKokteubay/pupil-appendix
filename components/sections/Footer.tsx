import type { Provenance } from "@/lib/types";

export default function Footer({ provenance }: { provenance: Provenance }) {
  const passed = provenance.reproduction.filter((r) => r.pass).length;
  return (
    <footer className="page-foot">
      <section>
        <h2>Data</h2>
        <p>
          StudyForrest Phase 2 movie-viewing eye recordings. Hanke, M., et al. (2016).{" "}
          <em>A studyforrest extension, simultaneous fMRI and eye gaze recordings during prolonged natural
          stimulation</em>. Scientific Data, 3, 160092.{" "}
          <a href="https://doi.org/10.1038/sdata.2016.92">doi:10.1038/sdata.2016.92</a>. Released under the Open Data
          Commons Public Domain Dedication and Licence (<a href="LICENSE_StudyForrest_PDDL.txt">PDDL text</a>). Participant
          numbers are StudyForrest source identifiers. See <a href="DATA_ATTRIBUTION.md">DATA_ATTRIBUTION.md</a>.
        </p>
      </section>
      <section>
        <h2>Team report</h2>
        <p>
          Curry, M., Wang, K. J., Biswas, R., &amp; Kokteubay, R. (2026).{" "}
          <em>Evaluating Linear, Nonlinear, and Temporal Models of Partially Observed Pupil Dynamics</em>. STAT GU4243
          final report, Columbia University. <a href={provenance.team_repo}>Team repository</a>.
        </p>
      </section>
      <section>
        <h2>Provenance</h2>
        <p>
          Extracted from team commit <code>{provenance.commit.slice(0, 12)}</code>
          {provenance.provenance_verified ? " (checksums verified)" : " (UNVERIFIED)"}. {passed} of{" "}
          {provenance.reproduction.length} report values reproduced; {provenance.cross_checks.length} cross-checks passed.
          Extract script SHA-256 <code>{provenance.extract_script_sha256.slice(0, 12)}</code>.
        </p>
      </section>
      <section>
        <h2>AI use</h2>
        <p>
          Built with Claude Code (Anthropic). Prompts and scope are recorded in <a href="AI_USE.md">AI_USE.md</a>. The
          takeaways are written by the student.
        </p>
      </section>
    </footer>
  );
}
