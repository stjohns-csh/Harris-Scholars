import { useState } from "react";
import { Link } from "react-router-dom";
import { Button, ButtonLink } from "../components/Button";
import { Checklist, type ChecklistItem } from "../components/ChecklistRow";
import { DraftNote } from "../components/DraftNote";
import { StatusBadge } from "../components/StatusBadge";
import { formatDay, formatMoment } from "../lib/dates";
import type { ApplicationRow, Cycle } from "./useApplication";
import { PARTS, partState, submitProblems, withDerived } from "./schema";

interface Props {
  app: ApplicationRow;
  cycle: Cycle | null;
  problem: string | null;
  submit: (pledgeName: string) => Promise<boolean>;
}

/** The last part: look everything over, make the promise, and submit. */
export function ReviewSubmit({ app, cycle, problem, submit }: Props) {
  const [name, setName] = useState(app.pledge_name ?? "");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);

  const editable = app.status === "draft" || app.status === "needs_fix";

  if (!editable) {
    return (
      <div className="card stack">
        <div>
          <StatusBadge tone="done">Submitted</StatusBadge>
        </div>
        <h2 style={{ margin: 0 }}>Thank you. Your application is in.</h2>
        {app.submitted_at && <p>You submitted it on {formatMoment(app.submitted_at)}.</p>}
        <p>
          Your school and your recommenders send your transcript and letters separately. Your checklist will show whether each one has arrived.{" "}
          <DraftNote>Arrival status appears once step 4 is built</DraftNote>
        </p>
        <p className="muted small">Your application can no longer be changed here. If the committee needs something fixed, it will show as Action needed on your checklist.</p>
        <div>
          <ButtonLink to="/apply">Back to your checklist</ButtonLink>
        </div>
      </div>
    );
  }

  const issues = submitProblems(app.answers);
  const answers = withDerived(app.answers);
  const guardian = typeof answers.guardianEmail === "string" ? answers.guardianEmail.trim() : "";
  const under18 = answers._under18 === "yes";
  const fixDay = formatDay(cycle?.fix_window_ends_at ?? null);

  const items: ChecklistItem[] = PARTS.filter((p) => p.built && p.slug !== "submit").map((p) => {
    const s = partState(p, app.answers);
    return {
      id: p.slug,
      label: `${p.n}. ${p.title}`,
      tone: s === "done" ? "done" : s === "in_progress" ? "progress" : "waiting",
      note: s === "done" ? "Done" : s === "in_progress" ? "In progress" : "Not started",
      action: (
        <ButtonLink to={`/apply/part/${p.n}`} variant="secondary">
          {s === "done" ? "Review" : "Open"}
        </ButtonLink>
      ),
    };
  });

  const ready = issues.length === 0 && agreed && name.trim() !== "";

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    await submit(name);
    setBusy(false);
  }

  return (
    <form className="stack" onSubmit={onSubmit}>
      {app.status === "needs_fix" && (
        <div className="card stack">
          <div>
            <StatusBadge tone="alert">Action needed</StatusBadge>
          </div>
          <p>{app.problem_message?.trim() || "The committee has asked for a change. Please check your application, then submit it again."}</p>
        </div>
      )}

      <div className="card stack">
        <h2 style={{ margin: 0 }}>Check your answers</h2>
        {issues.length === 0 ? (
          <p>Every required question is answered. You are welcome to open any part below and read it through once more.</p>
        ) : (
          <>
            <p role="status">A few things still need your attention before you can submit:</p>
            <ul style={{ margin: 0, paddingLeft: "1.25rem" }}>
              {issues.map((p, i) => (
                <li key={i} style={{ marginTop: i === 0 ? 0 : "0.5rem" }}>
                  <Link to={`/apply/part/${p.part}`}>{p.message}</Link>
                </li>
              ))}
            </ul>
          </>
        )}
        <Checklist items={items} label="Parts of your application" />
      </div>

      <div className="card stack">
        <h2 style={{ margin: 0 }}>What happens next</h2>
        <p>
          You can submit now. Your transcript and two letters are sent separately by your school and your recommenders, and they may arrive after you submit. You will see whether each one has arrived; you will not see the letters.{" "}
          <DraftNote>Whether to allow submitting before the transcript and letters arrive is still to be confirmed</DraftNote>
        </p>
        <p>
          If something is missing or needs fixing, your application will show Action needed, and you will have until {fixDay ?? "the end of the fix window"} to put it right.
        </p>
        {under18 && (
          <p>
            Because you are under 18, we will also email {guardian !== "" ? guardian : "your parent or guardian"} to let them know that you applied, and we will copy them on our emails to you.{" "}
            <DraftNote>Waiting on counsel's wording for minors</DraftNote>
          </p>
        )}
      </div>

      <div className="card stack">
        <h2 style={{ margin: 0 }}>Your promise</h2>
        <p>
          <DraftNote>Pledge wording still to be settled by the committee. The agreements below are adapted from the 2026 form; consent for applicants under 18 still needs counsel.</DraftNote>
        </p>
        <p>
          I promise that the essay in this application is my own work, written in my own words. I affirm that all the information in this application is true and correct to the best of my knowledge. I understand that false information may lead to disqualification or to the loss of an award.
        </p>
        <p className="small muted">If I am selected as a recipient, I understand and agree that:</p>
        <ul className="small" style={{ margin: 0, paddingLeft: "1.25rem" }}>
          <li>The Episcopal Diocese of Long Island may use my name, photograph and biographical information to promote the Barbara C. Harris Scholars Program for Truth and Reparations.</li>
          <li>Scholarship funds are paid directly to my school, not to me, and I must show proof of enrollment first.</li>
          <li>I will make every effort to send a professional headshot and a short biography for the program journal, and to attend the Juneteenth awards ceremony. Dates will be confirmed.</li>
          <li>All decisions about awards and payments are made at the sole discretion of the Diocese and are final.</li>
        </ul>

        <label className="choice">
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
          <span>I have read this, and I agree.</span>
        </label>
        <div className="field">
          <label htmlFor="pledge-name">Type your full name to sign</label>
          <span className="hint">Typing your name here is your signature.</span>
          <input id="pledge-name" className="input" type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
      </div>

      {problem && (
        <p role="alert" style={{ color: "var(--alert-fg)" }}>
          {problem}
        </p>
      )}

      <Button type="submit" large block disabled={!ready || busy} aria-describedby="submit-help">
        {busy ? "Submitting…" : app.status === "needs_fix" ? "Submit again" : "Submit my application"}
      </Button>
      <p id="submit-help" className="small muted" role="status" aria-live="polite">
        {issues.length > 0
          ? "Please finish the items above first."
          : !agreed || name.trim() === ""
            ? "Check the box and type your name to turn on the Submit button."
            : "You are ready. After you submit, you cannot change your answers unless the committee asks you to."}
      </p>
    </form>
  );
}
