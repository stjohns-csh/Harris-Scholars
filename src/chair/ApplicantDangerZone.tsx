import { useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { supabase } from "../lib/supabase";
import { DeletionList } from "./DeletionList";
import { plainError, useDeletionRequests } from "./useRetention";
import type { ChairApp } from "./useChair";

/** Remove one applicant completely, when they or their family ask. Waits 24 hours and can be cancelled. */
export function ApplicantDangerZone({ app }: { app: ChairApp }) {
  const { requests, reload } = useDeletionRequests();
  const mine = requests.filter((r) => r.application_id === app.id);
  const label = `Applicant #${String(app.applicant_number).padStart(4, "0")}`;
  const phrase = `DELETE ${label}`;
  const [typed, setTyped] = useState("");
  const [reason, setReason] = useState("");
  const [account, setAccount] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const open = mine.some((r) => r.cancelled_at === null && r.executed_at === null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (typed !== phrase || busy) return;
    setBusy(true);
    setProblem(null);
    const { error } = await supabase.rpc("request_applicant_deletion", { p_app: app.id, p_confirm: typed, p_delete_account: account, p_reason: reason.trim() || null });
    setBusy(false);
    if (error) {
      setProblem(plainError(error.message));
      return;
    }
    setTyped("");
    setReason("");
    reload();
  }

  return (
    <section className="danger-zone stack" aria-labelledby="applicant-danger">
      <h2 id="applicant-danger" style={{ margin: 0 }}>
        ⚠ DANGER ZONE: remove this applicant
      </h2>
      <p>
        Use this only when {label} or their family has asked to be removed. After 24 hours, <strong>everything about them is deleted for good</strong>: their answers, essay, transcript and letters (the files themselves), scores, rankings, decision and any messages about them. There is no way to get it back.
      </p>
      <p>
        If they were chosen as a recipient, their public profile is separate. Remove it from the recipients list yourself.
      </p>
      <DeletionList requests={mine} onChange={reload} />
      {!open && (
        <form className="stack" onSubmit={onSubmit}>
          <div className="field">
            <label htmlFor="why">Why (optional, kept only until the deletion runs)</label>
            <input id="why" className="input" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
          </div>
          <label className="choice-row">
            <span className="grow">Also delete their sign-in account (if they have no other application)</span>
            <span className="switch-state">{account ? "Yes" : "No"}</span>
            <input type="checkbox" role="switch" className="switch" checked={account} onChange={(e) => setAccount(e.target.checked)} />
          </label>
          <div className="field">
            <label htmlFor="typed">To continue, type exactly: {phrase}</label>
            <input id="typed" className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} />
          </div>
          {problem && (
            <p role="alert" style={{ color: "var(--alert-fg)" }}>
              {problem}
            </p>
          )}
          <div className="row">
            <Button type="submit" variant="danger" disabled={typed !== phrase || busy}>
              {busy ? "Scheduling…" : "Schedule deletion (runs in 24 hours)"}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
