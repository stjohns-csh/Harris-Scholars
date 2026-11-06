import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { PartForm } from "../application/PartForm";
import { PARTS, firstMissing, partByNumber } from "../application/schema";
import { useApplication } from "../application/useApplication";
import { Button } from "../components/Button";
import { DeadlineBanner } from "../components/DeadlineBanner";
import { SignedInHeader } from "../components/Layout";

/** One part of the application. Saves as you type. */
export function ApplyPart() {
  const { n } = useParams();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { loading, app, problem, saveState, setAnswers, retry, saveNow } = useApplication();
  const part = partByNumber(Number(n));
  const roleLabel = profile?.role === "student" ? "Applicant" : (profile?.role ?? "Signed in");

  if (!part) return <Navigate to="/apply" replace />;
  if (!loading && !app) return <Navigate to="/apply" replace />;

  async function go(path: string) {
    await saveNow();
    navigate(path);
  }

  const next = PARTS.find((p) => p.n === part.n + 1 && p.built);
  const missing = app ? firstMissing(part, app.answers) : null;

  return (
    <>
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

                <div className="card">
                  <PartForm part={part} answers={app.answers} onChange={setAnswers} />
                </div>

                {missing && <p className="small muted">Still to answer: {missing}. You can come back to it.</p>}

                <div className="form-actions">
                  <Button variant="secondary" large onClick={() => void go("/apply")}>
                    Back
                  </Button>
                  <Button large onClick={() => void go(next ? `/apply/part/${next.n}` : "/apply")}>
                    Save and continue
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      </main>
    </>
  );
}
