import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { Button, ButtonLink } from "../components/Button";
import { ScoreButtons } from "../components/ScoreButtons";
import { PlainBadge, StatusBadge, TrackBadge } from "../components/StatusBadge";
import { wordCount } from "../application/schema";
import { AnswerList } from "../chair/AnswerList";
import { FaithCard } from "../chair/FaithCard";
import { useChairApplication } from "../chair/useChair";
import { supabase } from "../lib/supabase";
import { BackIcon, FileIcon, WarnIcon } from "./icons";
import { Progress } from "./Progress";
import { QUALIFIERS, allAnswered, maxOf, suggestions, totalOf } from "./rubric";
import { ReviewShell, reviewName } from "./RequireReviewer";
import { useMyScore, useReviewTarget, useRubric } from "./useReview";

function kindLabel(kind: string): string {
  if (kind === "transcript") return "Transcript";
  if (kind === "letter") return "Recommendation letter";
  if (kind === "scanned_form") return "Original application form";
  if (kind === "resume") return "Resume";
  return "Other file";
}

/** One applicant: what they sent on the left, the rubric on the right, so a reviewer can read and score side by side. */
export function ReviewApplication() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { app, requests, files, loading, problem } = useChairApplication(id);
  const { rows, loading: rubricLoading } = useRubric(app?.cycle_id, app?.track);
  const { score, loading: scoreLoading, setScore } = useMyScore(id);
  const { round, qs, readOnly } = useReviewTarget();
  const hideDialog = useRef<HTMLDialogElement>(null);

  const [values, setValues] = useState<Record<string, string>>({});
  const [qualifiers, setQualifiers] = useState<Record<string, boolean>>({});
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (score) {
      setValues(score.values ?? {});
      setQualifiers(score.qualifiers ?? {});
      setComment(score.comment ?? "");
    }
  }, [score]);

  if (loading || !app) {
    return (
      <ReviewShell>
        <p>
          <Link to={`/review${qs()}`}>← My applications</Link>
        </p>
        {problem ? <p role="alert">{problem}</p> : <p role="status">One moment…</p>}
      </ReviewShell>
    );
  }

  const hints = suggestions(app.answers);
  const total = totalOf(rows, values);
  const max = maxOf(rows);
  const answered = rows.filter((r) => values[r.key] !== undefined && values[r.key] !== "").length;
  const complete = rows.length > 0 && allAnswered(rows, values);
  const left = rows.length - answered;
  const submitted = Boolean(score?.submitted_at);
  const anyDraftRow = rows.some((r) => r.is_draft);
  const gpaRaw = app.answers.ccGpa || app.answers.hsGpa;
  const gpa = typeof gpaRaw === "string" ? gpaRaw.trim() : "";

  async function save(submit: boolean) {
    if (!profile || !app || readOnly) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    const row = {
      application_id: app.id,
      reviewer_id: profile.id,
      round,
      values,
      qualifiers,
      comment: comment.trim() === "" ? null : comment.trim(),
      total,
      submitted_at: submit ? new Date().toISOString() : score?.submitted_at ?? null,
      updated_at: new Date().toISOString(),
    };
    const { error: e } = await supabase.from("scores").upsert(row, { onConflict: "application_id,reviewer_id,round" });
    setBusy(false);
    if (e) {
      setError("We could not save your score. Please try again in a moment.");
      return;
    }
    setScore({ application_id: app.id, values, qualifiers, comment: row.comment, total, submitted_at: row.submitted_at });
    setMessage(submit ? "Your score has been submitted. You may still change it until the chair closes this round." : "Saved. You can come back to finish later.");
  }

  async function hideIt() {
    if (!profile || !app) return;
    setBusy(true);
    const { error: e } = await supabase.from("conflicts").insert({ reviewer_id: profile.id, application_id: app.id });
    setBusy(false);
    if (e) {
      hideDialog.current?.close();
      setError("We could not hide that application. Please try again in a moment.");
      return;
    }
    navigate(`/review${qs()}`, { state: { notice: "That application is hidden from you now. If it was a mistake, please tell the chair." } });
  }

  /** One line of the scoring sheet. The essay line is shown under the essay itself, so it is read and scored in one place. */
  const renderRow = (r: (typeof rows)[number]) => (
    <div key={r.id} className="score-row">
      <ScoreButtons label={r.label} hint={r.hint ?? undefined} options={r.options} value={values[r.key] ?? null} onChange={(v) => setValues({ ...values, [r.key]: v })} disabled={readOnly} />
      {hints[r.key] && <div className="from-app">From the application: {hints[r.key]}</div>}
    </div>
  );
  const essayRow = rows.find((r) => r.key === "essay");

  return (
    <ReviewShell>
      <p>
        <Link to={`/review${qs()}`} className="row" style={{ minHeight: 44, display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 600 }}>
          <BackIcon /> My applications
        </Link>
      </p>
      <div className="stack-tight">
        <h1 style={{ margin: 0 }}>{reviewName(app)}</h1>
        <div className="row">
          <TrackBadge>{app.track === "academic" ? "Academic track" : "Vocational track"}</TrackBadge>
          {app.answers.episcopalAttends === "yes" && <PlainBadge>Episcopal church</PlainBadge>}
          {submitted ? <StatusBadge tone="done">You have scored this</StatusBadge> : score ? <StatusBadge tone="progress">Started, not finished</StatusBadge> : <StatusBadge tone="waiting">Not started</StatusBadge>}
        </div>
      </div>
      <div className="card">
        <Progress done={answered} total={rows.length} label={`${answered} of ${rows.length} lines scored`} />
      </div>

      <div className="review-grid">
        <div className="review-col">
          {gpa !== "" && (
            <div className="gpa-line">
              <span>GPA (self-reported)</span>
              <span>{gpa}</span>
            </div>
          )}
          <FaithCard answers={app.answers} />
          <AnswerList answers={app.answers} toPart={3} />
        </div>

        <div className="review-col">
          <section id="score" className="stack" aria-labelledby="score-heading">
            <h2 id="score-heading" style={{ margin: 0 }}>
              Your score
            </h2>
            <p className="hint" style={{ margin: 0 }}>
              1 is limited, 5 is outstanding. Use Save and finish later to keep your work.
            </p>
            {(rubricLoading || scoreLoading) && <p role="status">One moment…</p>}
            {!rubricLoading && rows.length === 0 && <p role="alert">The scoring sheet has not been set up for this application. Please tell the chair.</p>}
            {anyDraftRow && <p className="hint">The vocational rubric is a 2024 draft. The committee may still change it.</p>}
            {rows.filter((r) => r.key !== "essay").map(renderRow)}
            <fieldset className="score-group">
              <legend className="group-title">Eligibility checks</legend>
              <div className="group">
                {QUALIFIERS.map((q) => (
                  <label key={q.key} className="check-line">
                    <span className="grow">{q.label}</span>
                    <span className="switch-state">{qualifiers[q.key] ? "Yes" : "No"}</span>
                    <input type="checkbox" role="switch" className="switch" disabled={readOnly} checked={Boolean(qualifiers[q.key])} onChange={(e) => setQualifiers({ ...qualifiers, [q.key]: e.target.checked })} />
                  </label>
                ))}
              </div>
              <div className="hint group-note">Recorded for the committee. They do not add points.</div>
            </fieldset>
            <div className="score-row">
              <label htmlFor="comment">
                <strong>Your recommendation and comments</strong>
              </label>
              <textarea id="comment" className="input textarea" rows={5} readOnly={readOnly} value={comment} onChange={(e) => setComment(e.target.value)} />
            </div>
            {error && (
              <p role="alert" style={{ color: "var(--alert-fg)" }}>
                {error}
              </p>
            )}
            {message && <p role="status">{message}</p>}
          </section>

          {readOnly ? (
            <div className="card" role="status">
              <strong>Provisional total {total} of {max}</strong>
              <br />
              <span className="hint">{submitted ? "This reader has submitted this score." : score ? "This reader has started but not submitted." : "This reader has not started this file."}</span>
            </div>
          ) : (
          <div className="action-bar">
            <div className="grow">
              <strong>
                Provisional total {total} of {max}
              </strong>
              <br />
              <span className="hint">
                {complete ? "Every line is scored. You can submit." : `${left} ${left === 1 ? "line" : "lines"} still to score before you can submit`}
              </span>
            </div>
            <Button variant="secondary" disabled={busy || rows.length === 0} onClick={() => void save(false)}>
              Save and finish later
            </Button>
            <Button disabled={busy || !complete} onClick={() => void save(true)}>
              {submitted ? "Submit my changed score" : "Submit my score"}
            </Button>
          </div>
          )}
          <p className="hint" style={{ margin: 0 }}>
            The total is provisional. How the rubric is weighted is still for the committee to decide.
          </p>

          {!readOnly && (
          <section className="card stack no-print">
            <h2 style={{ margin: 0 }}>Do you know this applicant?</h2>
            <p>If you do, you can hide the application from yourself so another reviewer can read it.</p>
            <div>
              <Button variant="secondary" onClick={() => hideDialog.current?.showModal()}>
                I know this applicant
              </Button>
            </div>
          </section>
          )}
        </div>
      </div>

      <div className="review-wide">
        <div className="answer-grid">
          <AnswerList answers={app.answers} fromPart={4} />
        </div>
        <section className="card stack">
          <h2 style={{ margin: 0 }}>Essay</h2>
          {app.essay ? (
            <>
              <p className="hint" style={{ margin: 0 }}>
                {wordCount(app.essay)} words
              </p>
              <div className="essay-text">
                {app.essay.split(/\n{2,}/).map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>
            </>
          ) : (
            <p>No essay text is on file. If the essay was a scan, open it in the files below.</p>
          )}
          {essayRow && (
            <div className="essay-score">
              <h3 style={{ margin: 0 }}>Score the essay</h3>
              {renderRow(essayRow)}
            </div>
          )}
        </section>

        <section className="card stack">
          <h2 style={{ margin: 0 }}>Transcript and letters</h2>
          <ul className="plain-list">
            {requests.map((r) => (
              <li key={r.id}>
                <strong>
                  {r.kind === "transcript" ? "Transcript" : "Recommendation letter"}
                  {r.entered_name ? ` from ${r.entered_name}` : ""}
                </strong>
                <br />
                <span className="hint">{r.state === "uploaded" ? "Received" : "Not received yet"}</span>
              </li>
            ))}
          </ul>
          <ul className="plain-list">
            {files.map((f) => (
              <li key={f.id} className="row" style={{ alignItems: "center" }}>
                <FileIcon />
                {f.url ? (
                  <a href={f.url} target="_blank" rel="noopener noreferrer">
                    {kindLabel(f.kind)}: {f.original_name || "open file"}
                  </a>
                ) : (
                  <span>
                    {kindLabel(f.kind)}: {f.original_name || "file"} (we could not make a link)
                  </span>
                )}
              </li>
            ))}
          </ul>
          <p className="hint">Links open the original file and stop working after an hour. Reload the page for fresh links.</p>
          <div>
            <ButtonLink to={`/review/${app.id}/print`} variant="secondary">
              Print the whole application
            </ButtonLink>
          </div>
        </section>
      </div>

      <dialog ref={hideDialog} className="confirm" aria-labelledby="hide-title">
        <h2 id="hide-title">
          <span style={{ color: "var(--alert-fg)", display: "inline-flex" }}>
            <WarnIcon />
          </span>
          Hide {reviewName(app)} from you?
        </h2>
        <p>Choose this if you know the applicant, for example through church, school or family.</p>
        <p>You will no longer see this application or be able to score it. You can ask the chair if you hid it by mistake.</p>
        <div className="row">
          <Button autoFocus onClick={() => hideDialog.current?.close()}>
            Keep reading
          </Button>
          <Button variant="danger" disabled={busy} onClick={() => void hideIt()}>
            Yes, hide it from me
          </Button>
        </div>
      </dialog>
    </ReviewShell>
  );
}
