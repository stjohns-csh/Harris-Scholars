import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Button } from "../components/Button";
import { formatDay } from "../lib/dates";
import { supabase } from "../lib/supabase";
import { applicantsCsv, downloadText, scoresCsv } from "./exportCsv";
import { DeletionList } from "./DeletionList";
import { ChairShell } from "./RequireChair";
import { applicantName, useChairApplications } from "./useChair";
import { addMonths, isOpenRequest, plainError, useCycles, useDeletionRequests } from "./useRetention";

const RETENTION_CHOICES = [6, 12, 18, 24, 36, 60];

/** The end of a cycle: close it, save the records, schedule the cleanup, and (carefully) delete. */
export function ChairRecords() {
  const { cycles, loading, reload: reloadCycles } = useCycles();
  const { requests, reload: reloadRequests } = useDeletionRequests();
  const { apps: allApps } = useChairApplications();
  const [pickedId, setPickedId] = useState<string | null>(null);
  const cycle = cycles.find((c) => c.id === pickedId) ?? cycles[0];

  const [months, setMonths] = useState(12);
  const [closeAccounts, setCloseAccounts] = useState(false);
  const [saved, setSaved] = useState(false);
  const [deleteAccounts, setDeleteAccounts] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (cycle) setDeleteAccounts(cycle.purge_delete_accounts);
  }, [cycle?.id, cycle?.purge_delete_accounts]); // eslint-disable-line react-hooks/exhaustive-deps

  const cycleRequests = requests.filter((r) => r.scope === "cycle" && r.cycle_id === cycle?.id);
  const waiting = cycleRequests.some(isOpenRequest);

  async function call(key: string, run: () => PromiseLike<{ error: { message: string } | null }>, done: string) {
    setBusy(key);
    setProblem(null);
    setNote(null);
    const { error } = await run();
    setBusy(null);
    if (error) {
      setProblem(plainError(error.message));
      return false;
    }
    setNote(done);
    reloadCycles();
    reloadRequests();
    return true;
  }

  async function closeCycle() {
    if (!cycle) return;
    if (!window.confirm(`Close the ${cycle.year} cycle? Nobody, including you, can change applications, scores or decisions until you reopen it. Records will be kept ${months} months.`)) return;
    await call("close", () => supabase.rpc("close_cycle", { p_cycle: cycle.id, p_retention_months: months, p_delete_accounts: closeAccounts }), "The cycle is closed.");
  }
  async function reopen() {
    if (!cycle) return;
    if (!window.confirm(`Reopen the ${cycle.year} cycle? Editing is allowed again, and the saved-records mark is cleared.`)) return;
    await call("reopen", () => supabase.rpc("reopen_cycle", { p_cycle: cycle.id }), "The cycle is open again.");
  }
  async function recordExport() {
    if (!cycle) return;
    const ok = await call("export", () => supabase.rpc("record_cycle_export", { p_cycle: cycle.id }), "Recorded. Deleting this cycle is now possible.");
    if (ok) setSaved(false);
  }
  async function download(which: "applicants" | "scores") {
    if (!cycle) return;
    setBusy(which);
    setProblem(null);
    try {
      const text = which === "applicants" ? await applicantsCsv(cycle.id) : await scoresCsv(cycle.id);
      downloadText(`harris-scholars-${cycle.year}-${which}.csv`, text);
    } catch {
      setProblem("We could not prepare that spreadsheet. Please try again.");
    }
    setBusy(null);
  }
  async function scheduleDeletion(e: FormEvent) {
    e.preventDefault();
    if (!cycle || typed !== `DELETE ${cycle.year}`) return;
    const ok = await call("delete", () => supabase.rpc("request_cycle_deletion", { p_cycle: cycle.id, p_confirm: typed, p_delete_accounts: deleteAccounts }), "Scheduled. It will not run for 24 hours, and you can cancel it until then.");
    if (ok) setTyped("");
  }

  if (loading) {
    return (
      <ChairShell>
        <p role="status">One moment…</p>
      </ChairShell>
    );
  }
  if (!cycle) {
    return (
      <ChairShell>
        <h1>Records and cleanup</h1>
        <p>There is no cycle yet.</p>
      </ChairShell>
    );
  }

  const apps = allApps.filter((a) => a.cycle_id === cycle.id);
  const closed = cycle.closed_at !== null;
  const purged = cycle.purged_at !== null;
  const exported = cycle.exported_at !== null;
  const cleanupDate = closed && cycle.retention_months ? addMonths(cycle.closed_at!, cycle.retention_months) : null;
  const phrase = `DELETE ${cycle.year}`;

  return (
    <ChairShell>
      <h1>Records and cleanup</h1>
      {cycles.length > 1 && (
        <div className="field">
          <label htmlFor="cycle">Cycle</label>
          <select id="cycle" className="input" value={cycle.id} onChange={(e) => setPickedId(e.target.value)}>
            {cycles.map((c) => (
              <option key={c.id} value={c.id}>
                {c.year}
              </option>
            ))}
          </select>
        </div>
      )}
      <p>
        The {cycle.year} cycle: {purged ? "personal data has been deleted." : closed ? `closed ${formatDay(cycle.closed_at)}.` : "still open."} Work down the page in order.
      </p>
      {note && <p role="status">{note}</p>}
      {problem && (
        <p role="alert" style={{ color: "var(--alert-fg)" }}>
          {problem}
        </p>
      )}

      <section className="card stack" aria-labelledby="s1">
        <h2 id="s1" style={{ margin: 0 }}>1. Close the cycle</h2>
        <p>
          Closing makes every application, score, ranking and decision read-only for everyone, you included, and freezes the recipients list. Everyone can still read them. You can reopen it until its personal data is deleted.
        </p>
        {!closed ? (
          <>
            <div className="field">
              <label htmlFor="months">Keep the records for</label>
              <select id="months" className="input" value={months} onChange={(e) => setMonths(Number(e.target.value))}>
                {RETENTION_CHOICES.map((m) => (
                  <option key={m} value={m}>
                    {m} months after closing
                  </option>
                ))}
              </select>
              <span className="hint">After that, personal data is scheduled for deletion automatically. It still waits 24 hours and you are emailed first.</span>
            </div>
            <label className="choice-row">
              <span className="grow">When the cleanup runs, also delete student sign-ins that have no other application</span>
              <span className="switch-state">{closeAccounts ? "Yes" : "No"}</span>
              <input type="checkbox" role="switch" className="switch" checked={closeAccounts} onChange={(e) => setCloseAccounts(e.target.checked)} />
            </label>
            <div className="row">
              <Button onClick={() => void closeCycle()} disabled={busy === "close"}>
                {busy === "close" ? "Closing…" : `Close the ${cycle.year} cycle`}
              </Button>
            </div>
          </>
        ) : (
          <>
            <p>
              ✓ Closed {formatDay(cycle.closed_at)}. Records are kept {cycle.retention_months} months, until {cleanupDate ? formatDay(cleanupDate.toISOString()) : ""}.
            </p>
            {!purged && (
              <div className="row">
                <Button variant="secondary" onClick={() => void reopen()} disabled={busy === "reopen" || waiting}>
                  Reopen the cycle
                </Button>
                {waiting && <span className="hint">Cancel the waiting deletion below first.</span>}
              </div>
            )}
          </>
        )}
      </section>

      <section className="card stack" aria-labelledby="s2">
        <h2 id="s2" style={{ margin: 0 }}>2. Save the records</h2>
        <p>
          Before anything is deleted, save these for the diocese's records. Nothing here changes any data.
        </p>
        {!closed && <p className="hint">Close the cycle first.</p>}
        {closed && !purged && (
          <>
            <div className="row">
              <Button variant="secondary" onClick={() => void download("applicants")} disabled={busy === "applicants"}>
                {busy === "applicants" ? "Preparing…" : "Download applicants (spreadsheet)"}
              </Button>
              <Button variant="secondary" onClick={() => void download("scores")} disabled={busy === "scores"}>
                {busy === "scores" ? "Preparing…" : "Download scores (spreadsheet)"}
              </Button>
            </div>
            <details>
              <summary>Packets with the transcript and letters ({apps.length} applicants)</summary>
              <p className="hint" style={{ paddingTop: 8 }}>
                Open each packet, choose Print, and save it as a PDF to the diocese's records. Wait until every page has appeared first.
              </p>
              <ul className="plain-list">
                {apps.map((a) => (
                  <li key={a.id}>
                    <Link to={`/chair/applications/${a.id}/print`} target="_blank" rel="noopener noreferrer">
                      {applicantName(a)} (opens in a new tab)
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
            {exported ? (
              <p>✓ You recorded on {formatDay(cycle.exported_at)} that the records were saved.</p>
            ) : (
              <>
                <label className="choice-row">
                  <span className="grow">I have saved the spreadsheets and the packets I need to the diocese's records.</span>
                  <span className="switch-state">{saved ? "Yes" : "No"}</span>
                  <input type="checkbox" role="switch" className="switch" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
                </label>
                <p className="hint">The portal cannot check where you saved them. This is your word that it is done.</p>
                <div className="row">
                  <Button onClick={() => void recordExport()} disabled={!saved || busy === "export"}>
                    Record that the records are saved
                  </Button>
                </div>
              </>
            )}
          </>
        )}
      </section>

      <section className="card stack" aria-labelledby="s3">
        <h2 id="s3" style={{ margin: 0 }}>3. Scheduled cleanup</h2>
        {closed && cleanupDate ? (
          <p>
            {purged
              ? "The cleanup has run."
              : `On ${formatDay(cleanupDate.toISOString())}, the system files a deletion for this cycle. That works only if step 2 is recorded by then. It then waits 24 hours, you are emailed, and you can cancel.`}
          </p>
        ) : (
          <p>Choose a retention period in step 1.</p>
        )}
        <p className="hint">
          The cleanup keeps each applicant's number, track, status and dates, scores (numbers only), rankings, decisions and the recipients list. It removes answers, essays, pledge names, parent emails, uploaded files, letters and transcripts, reviewer comments, counselor and recommender records, and messages about applicants.
        </p>
      </section>

      <section className="danger-zone stack" aria-labelledby="s4">
        <h2 id="s4" style={{ margin: 0 }}>⚠ DANGER ZONE: delete this cycle's personal data</h2>
        <p>
          This permanently deletes the applicants' answers, essays, transcripts, letters and the files themselves for the whole {cycle.year} cycle. <strong>It cannot be undone once it runs.</strong> It does not run right away: it waits 24 hours, you are emailed, and you can cancel any time before then.
        </p>
        <DeletionList requests={cycleRequests} onChange={reloadRequests} />
        {purged ? (
          <p>This cycle's personal data has been deleted.</p>
        ) : !closed || !exported ? (
          <p className="hint">Locked until the cycle is closed (step 1) and the records are saved (step 2).</p>
        ) : waiting ? null : (
          <form className="stack" onSubmit={scheduleDeletion}>
            <label className="choice-row">
              <span className="grow">Also delete student sign-ins that have no other application</span>
              <span className="switch-state">{deleteAccounts ? "Yes" : "No"}</span>
              <input type="checkbox" role="switch" className="switch" checked={deleteAccounts} onChange={(e) => setDeleteAccounts(e.target.checked)} />
            </label>
            <div className="field">
              <label htmlFor="typed">To continue, type exactly: {phrase}</label>
              <input id="typed" className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} />
            </div>
            <div className="row">
              <Button type="submit" variant="danger" disabled={typed !== phrase || busy === "delete"}>
                {busy === "delete" ? "Scheduling…" : "Schedule deletion (runs in 24 hours)"}
              </Button>
            </div>
          </form>
        )}
      </section>

      <p className="hint no-print">To remove one applicant who has asked, open their application and use the danger zone at the bottom of that page.</p>
    </ChairShell>
  );
}
