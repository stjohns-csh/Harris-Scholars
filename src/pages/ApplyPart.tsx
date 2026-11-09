import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { PartForm } from "../application/PartForm";
import { ReviewSubmit } from "../application/ReviewSubmit";
import { PARTS, firstMissing, partByNumber, partState } from "../application/schema";
import { sendRequests } from "../application/sendRequests";
import { useApplication } from "../application/useApplication";
import { Button } from "../components/Button";
import { DeadlineBanner } from "../components/DeadlineBanner";
import { PapersStatus } from "../components/PapersStatus";
import { StudentAlertBar } from "../components/StudentAlertBar";
import { SignedInHeader } from "../components/Layout";

/** One part of the application. Saves as you type. The last part reviews and submits. */
export function ApplyPart() {
  const { n } = useParams();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { loading, cycle, app, problem, saveState, setAnswers, retry, saveNow, submit } = useApplication();
  const part = partByNumber(Number(n));
  const roleLabel = profile?.role === "student" ? "Applicant" : (profile?.role ?? "Signed in");

  if (!part) return <Navigate to="/apply" replace />;
  if (!loading && !app) return <Navigate to="/apply" replace />;

  async function go(path: string) {
    await saveNow();
    navigate(path);
  }

  // After part 6 the people are emailed their links (the server skips anyone already emailed). Not awaited:
  // the student moves on at once, and the call is repeated after submitting in case it did not go through.
  async function continueFrom(path: string) {
    await saveNow();
    if (part && part.slug === "people" && app && partState(part, app.answers) === "done") void sendRequests(app.id);
    navigate(path);
  }

  async function submitAndSend(pledgeName: string): Promise<boolean> {
    const ok = await submit(pledgeName);
    if (ok && app) void sendRequests(app.id);
    return ok;
  }

  const isSubmitPart = part.slug === "submit";
  // After submitting, the database no longer accepts edits, so the form is shown for reading only.
  const locked = app !== null && app.status !== "draft" && app.status !== "needs_fix";
  const next = PARTS.find((p) => p.n === part.n + 1 && p.built);
  const missing = app && !isSubmitPart ? firstMissing(part, app.answers) : null;

  return (
    <>
      <StudentAlertBar cycle={cycle} app={app} checklistLink />
      <SignedInHeader role={roleLabel} />
      <main id="main" tabIndex={-1}>
        <div className="container page" style={{ maxWidth: 640 }}>
          <div className="stack">
            <p className="small muted">
              <Link
                to="/apply"
                onClick={(e) => {
                  e.preventDefault();
                  void go("/apply");
                }}
              >
                Back to the checklist
              </Link>
            </p>
            <div className="stack-tight">
              <span className="small muted">
                Part {part.n} of {PARTS.length}
              </span>
              <h1>{part.title}</h1>
            </div>
            <DeadlineBanner />

            {loading || !app ? (
              <p role="status">One moment…</p>
            ) : isSubmitPart ? (
              <ReviewSubmit app={app} cycle={cycle} problem={problem} submit={submitAndSend} />
            ) : (
              <>
                {locked ? (
                  <p className="muted" role="status">
                    You have submitted your application, so it can no longer be changed here. You can still read your answers.
                  </p>
                ) : (
                  <>
                    <p className={`save-state ${saveState === "error" ? "is-error" : ""}`} role="status" aria-live="polite">
                      {saveState === "saving" && "Saving…"}
                      {saveState === "saved" && "Saved. You can leave and come back any time."}
                      {saveState === "idle" && "Everything you type is saved automatically."}
                      {saveState === "error" && (problem ?? "We could not save just now.")}
                    </p>
                    {saveState === "error" && (
                      <div>
                        <Button variant="secondary" onClick={retry}>
                          Try saving again
                        </Button>
                      </div>
                    )}
                  </>
                )}

                <div className="card">
                  <fieldset disabled={locked} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
                    <PartForm part={part} answers={app.answers} onChange={setAnswers} />
                  </fieldset>
                </div>

                {part.slug === "people" && <PapersStatus applicationId={app.id} locked={locked} />}

                {!locked && missing && <p className="small muted">Still to answer: {missing}. You can come back to it.</p>}

                <div className="form-actions">
                  <Button variant="secondary" large onClick={() => void go("/apply")}>
                    Back
                  </Button>
                  {!locked && (
                    <Button large onClick={() => void continueFrom(next ? `/apply/part/${next.n}` : "/apply")}>
                      Save and continue
                    </Button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </main>
    </>
  );
}
