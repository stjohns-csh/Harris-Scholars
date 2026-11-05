import { useState } from "react";
import { Button } from "../components/Button";
import { Checklist } from "../components/ChecklistRow";
import { DeadlineBanner } from "../components/DeadlineBanner";
import { FileUpload } from "../components/FileUpload";
import { ProgressBar } from "../components/ProgressBar";
import { ScoreButtons } from "../components/ScoreButtons";
import { PlainBadge, StatusBadge, TrackBadge } from "../components/StatusBadge";
import { Tabs } from "../components/Tabs";

const SWATCHES = [
  ["--bg", "Page"],
  ["--surface", "Cards"],
  ["--tint", "Tint"],
  ["--line", "Border"],
  ["--primary", "Primary"],
  ["--deep", "Deep blue"],
  ["--ink", "Text"],
  ["--muted", "Muted"],
];

/** Internal review page for the shared components. Remove or protect before launch. */
export function Gallery() {
  const [essay, setEssay] = useState<string | null>("4");
  const [gpa, setGpa] = useState<string | null>("3.5");
  return (
    <div className="stack">
      <h1>Component gallery</h1>
      <p className="muted">Internal page for checking the shared pieces. Not part of the public site.</p>

      <h2>Palette</h2>
      <div className="row" style={{ gap: 12 }}>
        {SWATCHES.map(([v, n]) => (
          <div key={v} style={{ width: 96 }}>
            <div style={{ height: 52, borderRadius: 8, background: `var(${v})`, border: "1px solid var(--line)" }} />
            <div className="small">{n}</div>
            <div className="small muted">{v}</div>
          </div>
        ))}
      </div>

      <h2>Status badges</h2>
      <div className="row">
        <StatusBadge tone="done">Done</StatusBadge>
        <StatusBadge tone="progress">In progress</StatusBadge>
        <StatusBadge tone="waiting">Waiting</StatusBadge>
        <StatusBadge tone="alert">Needs attention</StatusBadge>
        <TrackBadge>Academic track</TrackBadge>
        <PlainBadge>Draft</PlainBadge>
      </div>

      <h2>Deadline banners</h2>
      <DeadlineBanner />
      <DeadlineBanner urgent />

      <h2>Buttons</h2>
      <div className="row">
        <Button>Save and continue</Button>
        <Button variant="secondary">Back</Button>
        <Button variant="danger">Problem</Button>
        <Button disabled>Unavailable</Button>
      </div>
      <Button large block>
        Continue application
      </Button>

      <h2>Progress and checklist</h2>
      <ProgressBar done={2} total={5} note="Saved automatically" />
      <Checklist
        label="Example checklist"
        items={[
          { id: "a", label: "Essay", tone: "done", note: "Done" },
          { id: "b", label: "Transcript", tone: "waiting", note: "Waiting on [counselor name]" },
          { id: "c", label: "Recommendation 2", tone: "alert", note: "The email did not go through." },
        ]}
      />

      <h2>Tabs</h2>
      <Tabs
        label="Applicant sections"
        tabs={[
          { id: "summary", label: "Summary", panel: <p>Summary of the applicant goes here.</p> },
          { id: "essay", label: "Essay", panel: <p>The essay goes here.</p> },
          { id: "transcript", label: "Transcript", panel: <p>The transcript goes here.</p> },
          { id: "letters", label: "Letters (2)", panel: <p>The two letters go here.</p> },
        ]}
      />

      <h2>Score buttons</h2>
      <div className="card stack">
        <ScoreButtons label="Essay" hint="Well-developed (4)" options={["1", "2", "3", "4", "5"]} value={essay} onChange={setEssay} />
        <ScoreButtons label="Academic average" hint="3.5, B+" options={["2.0", "2.5", "3.0", "3.5", "4.0"]} value={gpa} onChange={setGpa} />
      </div>

      <h2>File upload</h2>
      <FileUpload label="Upload the transcript" />
    </div>
  );
}
