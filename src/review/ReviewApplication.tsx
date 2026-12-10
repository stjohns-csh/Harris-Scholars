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
import { FileIcon, WarnIcon } from "./icons";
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

/**
 * One applicant: what they sent on the left, the score sheet pinned on the right, so a reviewer can read and score side by side.
 * On wide screens the name, the score so far, Save and Submit and every score line sit in one pinned panel (nothing else sticks).
 * On narrow screens a slim bar stays at the top and the score lines follow the reading.
 */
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
  // Set when the reader presses Submit before every line is scored: the missing lines are then marked in words.
  const [tried, setTried] = useState(false);

  useEffect(() => {
    if (score) {
      setValues(score.values ?? {});
      setQualifiers(score.qualifiers ?? {});
      setComment(score.comment ?? "");
    }
  }, [score]);

  useEffect(() => {
    setTried(false);
  }, [id]);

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
  const isScored = (key: string) => values[key] !== undefined && values[key] !== "";
  const answered = rows.filter((r) => isScored(r.key)).length;
  const complete = rows.length > 0 && allAnswered(rows, values);
  const left = rows.length - answered;
  const submitted = Boolean(score?.submitted_at);
  const anyDraftRow = rows.some((r) => r.is_draft);
  const gpaRaw = app.answers.ccGpa || app.answers.hsGpa;
  const gpa = typeof gpaRaw === "string" ? gpaRaw.trim() : "";
  const incompleteNote = tried && !complete && !readOnly ? (left === 1 ? "One line still needs a score." : `${left} lines still need a score.`) : null;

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

  /** The submit button stays pressable. If lines are missing it says which, instead of sitting there grayed out. */
  function submitClicked() {
    if (!complete) {
      setTried(true);
      return;
    }
    void save(true);
  }

  /** One line of the scoring sheet. */
  const renderRow = (r: (typeof rows)[number]) => (
    <div key={r.id} className="score-row">
      <ScoreButtons label={r.label} hint={r.hint ?? undefined} options={r.options} value={values[r.key] ?? null} onChange={(v) => setValues({ ...values, [r.key]: v })} disabled={readOnly} />
      {tried && !readOnly && !isScored(r.key) && (
        <div className="needs-score">
          <WarnIcon /> Please choose a score for this line.
        </div>
      )}
      {hints[r.key] && <div className="from-app">{hints[r.key]}</div>}
    </div>
  );

  /**
   * Who this is, the score so far, and the buttons. It is drawn twice: in the slim bar for narrow screens and at the top of the
   * pinned panel for wide ones. The stylesheet shows one of them and hides the other, so a screen reader meets it once.
   */
  const scoreHeader = (
    <>
      <div className="score-top-who">
        <h1>{reviewName(app)}</h1>
      </div>
      <div className="score-top-total" role="status" aria-live="polite">
        <span className="score-top-label">{submitted ? "Submitted score" : "Score so far"}</span>
        <span className="score-top-num">
          {total}
          <span className="score-top-of"> of {max}</span>
        </span>
        <span className="score-top-sub">
          {answered} of {rows.length} lines scored{!complete && rows.length > 0 && !readOnly ? ` · ${left} to go` : ""}
        </span>
      </div>
      {readOnly ? (
        <p className="score-top-actions hint" style={{ margin: 0 }}>
          {submitted ? "This reader has submitted this score." : score ? "This reader has started but not submitted." : "This reader has not started this file."}
        </p>
      ) : (
        <div className="score-top-actions">
          <Button variant="secondary" disabled={busy || rows.length === 0} onClick={() => void save(false)}>
            Save, finish later
          </Button>
          <Button disabled={busy || rows.length === 0} onClick={submitClicked}>
            {submitted ? "Submit changed score" : "Submit my score"}
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="score-top-note is-error">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="score-top-note">
          {message}
        </p>
      )}
      {incompleteNote && (
        <p role="status" className="score-top-note is-error">
          {incompleteNote}
        </p>
      )}
    </>
  );

  return (
    <ReviewShell>
      {/* Narrow screens only: stays in view while the reader scrolls. */}
      <div className="score-top" role="region" aria-label="Applicant and score">
        {scoreHeader}
      </div>

      <div className="review-layout">
        <div className="read-col">
          <div className="row app-meta">
            <TrackBadge>{app.track === "academic" ? "Academic track" : "Vocational track"}</TrackBadge>
            {app.answers.episcopalAttends === "yes" && <PlainBadge>Episcopal church</PlainBadge>}
            {submitted ? <StatusBadge tone="done">Score submitted</StatusBadge> : score ? <StatusBadge tone="progress">Started, not finished</StatusBadge> : <StatusBadge tone="waiting">Not started</StatusBadge>}
          </div>

          <nav className="chips jump" aria-label="Jump to a part of this application">
            <a className="chip" href="#answers">
              Application answers
            </a>
            <a className="chip" href="#papers">
              Transcript and letters
            </a>
            <a className="chip" href="#essay">
              Essay
            </a>
            <a className="chip" href="#finish">
              Comments
            </a>
            <a className="chip jump-score" href="#score">
              Score sheet
            </a>
          </nav>

          {/* Reading order: the facts first (answers, transcript, letters), then the essay. */}
          <div id="answers" className="read-answers">
            {gpa !== "" && (
              <div className="gpa-line">
                <span>GPA (self-reported)</span>
                <span>{gpa}</span>
              </div>
            )}
            <FaithCard answers={app.answers} />
            <AnswerList answers={app.answers} />
          </div>

          <section id="papers" className="card stack">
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

          <section id="essay" className="card stack">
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
          </section>
        </div>

        {/* Wide screens: pinned beside the reading, from the first line to the last. */}
        <aside id="score" className="score-panel" aria-label="Score sheet">
          <div className="pin-head" role="region" aria-label="Applicant and score">
            {scoreHeader}
          </div>
          <p className="hint score-intro">1 is limited, 5 is outstanding.</p>
          {(rubricLoading || scoreLoading) && <p role="status">One moment…</p>}
          {!rubricLoading && rows.length === 0 && <p role="alert">The scoring sheet has not been set up for this application. Please tell the chair.</p>}
          {anyDraftRow && <p className="hint">The vocational rubric is a 2024 draft. The committee may still change it.</p>}
          {rows.map(renderRow)}
        </aside>

        {/* The end of the reading: eligibility checks, the reader's own words, and the conflict-of-interest option. */}
        <div id="finish" className="finish-col">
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
          <p className="hint" style={{ margin: 0 }}>
            Your choices are kept when you press Save. The total is provisional. How the rubric is weighted is still for the committee to decide.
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
