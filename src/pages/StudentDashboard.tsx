import { useState } from "react";
import { useAuth } from "../auth/AuthProvider";
import { PARTS, partState, reviewState, type PartState } from "../application/schema";
import { useApplication } from "../application/useApplication";
import { Button, ButtonLink } from "../components/Button";
import { Checklist, type ChecklistItem } from "../components/ChecklistRow";
import { DeadlineBanner } from "../components/DeadlineBanner";
import { DraftNote } from "../components/DraftNote";
import { PapersStatus } from "../components/PapersStatus";
import { StudentAlertBar } from "../components/StudentAlertBar";
import { SignedInHeader } from "../components/Layout";
import { ProgressBar } from "../components/ProgressBar";
import { TrackBadge } from "../components/StatusBadge";
import { formatDay } from "../lib/dates";

const TRACK_LABEL = { academic: "Academic track", vocational: "Vocational track" } as const;

/** The applicant's home page after sign-in: the checklist of the seven parts. */
export function StudentDashboard() {
  const { profile } = useAuth();
  const { loading, cycle, app, problem, start, changeTrack } = useApplication();
  const [track, setTrack] = useState<"academic" | "vocational">("academic");
  const roleLabel = profile?.role === "student" ? "Applicant" : (profile?.role ?? "Signed in");

  return (
    <>
      <StudentAlertBar cycle={cycle} app={app} />
      <SignedInHeader role={roleLabel} />
      <main id="main" tabIndex={-1}>
        <div className="container page" style={{ maxWidth: 640 }}>
          <div className="stack">
            <h1>{app ? "Your application" : "Welcome"}</h1>
            {!app && <p className="lede">You are signed in as {profile?.email}.</p>}
            <DeadlineBanner />

            {problem && (
              <p role="alert" style={{ color: "var(--alert-fg)" }}>
                {problem}
              </p>
            )}

            {loading && <p role="status">One moment…</p>}

            {!loading && !app && cycle && !cycle.is_open && (
              <div className="card stack">
                <h2 style={{ margin: 0 }}>Applications are not open yet</h2>
                <p>
                  {formatDay(cycle.opens_at)
                    ? `Applications open on ${formatDay(cycle.opens_at)}. You can come back then with the same email address.`
                    : "We will open applications soon. You can come back with the same email address."}
                </p>
              </div>
            )}

            {!loading && !app && cycle && cycle.is_open && (
              <form
                className="card stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  void start(track);
                }}
              >
                <h2 style={{ margin: 0 }}>Start your application</h2>
                <fieldset className="field choices">
                  <legend>Which kind of program will you attend?</legend>
                  <label className="choice">
                    <input type="radio" name="track" checked={track === "academic"} onChange={() => setTrack("academic")} />
                    <span>Academic: a college or university</span>
                  </label>
                  <label className="choice">
                    <input type="radio" name="track" checked={track === "vocational"} onChange={() => setTrack("vocational")} />
                    <span>Vocational: a trade or technical program</span>
                  </label>
                  <span className="hint">
                    You can change this later while your application is still a draft. <DraftNote>Track wording needs approval</DraftNote>
                  </span>
                </fieldset>
                <Button type="submit" large block>
                  Start my application
                </Button>
              </form>
            )}

            {app && (
              <>
                <div className="row">
                  <TrackBadge>{TRACK_LABEL[app.track]}</TrackBadge>
                  {app.status === "draft" && (
                    <Button variant="secondary" onClick={() => void changeTrack(app.track === "academic" ? "vocational" : "academic")}>
                      Switch to {app.track === "academic" ? "vocational" : "academic"}
                    </Button>
                  )}
                </div>
                <ChecklistCard answers={app.answers} status={app.status} />
                <PapersStatus applicationId={app.id} locked={app.status !== "draft" && app.status !== "needs_fix"} />
              </>
            )}
          </div>
        </div>
      </main>
    </>
  );
}

function ChecklistCard({ answers, status }: { answers: Record<string, string | string[]>; status: string }) {
  const submitted = status !== "draft" && status !== "needs_fix";
  const states: PartState[] = [];
  for (const p of PARTS) states.push(p.slug === "submit" ? reviewState(states, status) : partState(p, answers));
  const done = states.filter((s) => s === "done").length;
  const items: ChecklistItem[] = PARTS.map((p, i) => {
    const s = states[i];
    const isSubmit = p.slug === "submit";
    const tone = s === "done" ? "done" : s === "in_progress" ? "progress" : "waiting";
    let note = !p.built ? "Coming soon" : s === "done" ? "Done" : s === "in_progress" ? "In progress" : "Not started";
    let button = s === "done" ? "Review" : s === "in_progress" ? "Continue" : "Start";
    if (isSubmit) {
      note = submitted ? "Submitted" : status === "needs_fix" ? "Action needed" : s === "in_progress" ? "Ready to submit" : "Finish the parts above first";
      button = submitted ? "View" : s === "in_progress" ? "Review and submit" : "Review";
    }
    return {
      id: p.slug,
      label: `${p.n}. ${p.title}${p.blurb ? ` (${p.blurb.toLowerCase()})` : ""}`,
      tone,
      note,
      action: p.built ? (
        <ButtonLink to={`/apply/part/${p.n}`} variant="secondary">
          {button}
        </ButtonLink>
      ) : undefined,
    };
  });
  return (
    <div className="card stack">
      <ProgressBar done={done} total={PARTS.length} noun="parts finished" note="Saved automatically" />
      <Checklist items={items} label="Parts of your application" />
    </div>
  );
}
