import { Button } from "../components/Button";
import { Checklist, type ChecklistItem } from "../components/ChecklistRow";
import { DeadlineBanner } from "../components/DeadlineBanner";
import { DraftNote } from "../components/DraftNote";
import { ProgressBar } from "../components/ProgressBar";
import { SignedInHeader } from "../components/Layout";
import { PlainBadge, TrackBadge } from "../components/StatusBadge";

// SAMPLE DATA. Real data arrives with the database in step 3.
const ITEMS: ChecklistItem[] = [
  { id: "form", label: "Application form", tone: "progress", note: "In progress. Continue where you left off." },
  { id: "essay", label: "Essay", tone: "done", note: "Done" },
  { id: "transcript", label: "Transcript", tone: "waiting", note: "Waiting on [counselor name]" },
  { id: "rec1", label: "Recommendation 1", tone: "waiting", note: "Waiting on [recommender name]" },
  {
    id: "rec2",
    label: "Recommendation 2",
    tone: "alert",
    note: "The email did not go through. Check the address.",
    action: <Button variant="danger">Fix</Button>,
  },
];

export function StudentDashboard() {
  const done = ITEMS.filter((i) => i.tone === "done").length;
  return (
    <>
      <SignedInHeader role="Applicant (sample screen)" />
      <main id="main" tabIndex={-1}>
        <div className="container page" style={{ maxWidth: 640 }}>
          <div className="stack">
            <h1>Your application</h1>
            <div className="row">
              <TrackBadge>Academic track</TrackBadge>
              <PlainBadge>Draft</PlainBadge>
            </div>
            <DeadlineBanner />
            <ProgressBar done={done} total={ITEMS.length} note="Saved automatically" />
            <Checklist items={ITEMS} label="What is ready and what is waiting" />
            <Button large block>
              Continue application
            </Button>
            <Button variant="secondary" large block>
              Save and finish later
            </Button>
            <p className="muted small">
              Letters stay private. You can see whether each one has arrived, but not what it says.
            </p>
            <p>
              <DraftNote>Sample content, not real data</DraftNote>
            </p>
          </div>
        </div>
      </main>
    </>
  );
}
