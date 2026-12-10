import { useState } from "react";
import { Button } from "../components/Button";
import { formatMoment } from "../lib/dates";
import { supabase } from "../lib/supabase";
import { plainError, isOpenRequest, type DeletionRow } from "./useRetention";

function hoursLeft(iso: string): number {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 3_600_000));
}

/** Deletions that are waiting, with the time they will run and a Cancel button, then the ones already finished or cancelled. */
export function DeletionList({ requests, onChange }: { requests: DeletionRow[]; onChange: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const waiting = requests.filter(isOpenRequest);
  const past = requests.filter((r) => !isOpenRequest(r)).slice(0, 8);

  async function cancel(id: string) {
    setBusy(id);
    setProblem(null);
    const { error } = await supabase.rpc("cancel_deletion", { p_request: id });
    setBusy(null);
    if (error) setProblem(plainError(error.message));
    onChange();
  }

  return (
    <div className="stack">
      {waiting.length === 0 && <p>No deletion is waiting.</p>}
      {waiting.map((r) => {
        const due = new Date(r.execute_after).getTime() <= Date.now();
        return (
          <div key={r.id} className="deletion-waiting" role="group" aria-label="A deletion that is waiting">
            <p style={{ margin: 0 }}>
              <strong>⚠ {r.scope === "cycle" ? "Whole cycle" : r.applicant_label}: waiting to be deleted</strong>
            </p>
            <p style={{ margin: 0 }}>
              {due
                ? "The 24 hours are over. It will run at the next hourly check unless you cancel now."
                : `It can run after ${formatMoment(r.execute_after)} (about ${hoursLeft(r.execute_after)} ${hoursLeft(r.execute_after) === 1 ? "hour" : "hours"} from now).`}
            </p>
            <p className="hint" style={{ margin: 0 }}>
              {r.source === "schedule" ? "Filed automatically when the retention period ended." : "Requested in the portal."}
              {r.delete_account && " The student's sign-in will be deleted too."}
              {r.last_error && ` The last attempt did not finish: ${r.last_error}. It will try again.`}
            </p>
            <div className="row">
              <Button variant="secondary" onClick={() => void cancel(r.id)} disabled={busy === r.id}>
                {busy === r.id ? "Cancelling…" : "Cancel this deletion"}
              </Button>
            </div>
          </div>
        );
      })}
      {problem && (
        <p role="alert" style={{ color: "var(--alert-fg)" }}>
          {problem}
        </p>
      )}
      {past.length > 0 && (
        <details>
          <summary>Earlier requests</summary>
          <ul className="plain-list" style={{ paddingTop: 8 }}>
            {past.map((r) => (
              <li key={r.id}>
                {r.scope === "cycle" ? "Whole cycle" : r.applicant_label}:{" "}
                {r.executed_at ? `deleted ${formatMoment(r.executed_at)}` : `cancelled ${formatMoment(r.cancelled_at)}`}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
