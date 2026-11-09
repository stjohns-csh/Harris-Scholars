import { useState } from "react";
import { useRequests, type RequestRow } from "../application/useRequests";
import { formatDay } from "../lib/dates";
import { Button } from "./Button";
import { Checklist, type ChecklistItem } from "./ChecklistRow";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Shows the student whether the transcript and each letter has arrived (status only, never a letter's words),
 * and offers "Send a reminder" once an item has waited a week. The server decides whether a reminder is allowed.
 */
export function PapersStatus({ applicationId, locked = false }: { applicationId: string; locked?: boolean }) {
  const { rows, loaded, nudge } = useRequests(applicationId);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  if (!loaded || rows.length === 0) return null;

  async function onNudge(row: RequestRow) {
    setBusyId(row.id);
    setMessage("");
    const { status, nextDate } = await nudge(row);
    setBusyId(null);
    const who = row.entered_name || "them";
    if (status === "sent") setMessage(`We sent ${who} a reminder.`);
    else if (status === "too_soon")
      setMessage(`${who} was emailed recently. You can send another reminder after ${formatDay(nextDate) ?? "a few days from now"}. Please also give them a call or a note yourself.`);
    else if (status === "received") setMessage(`${who} has already sent it. Thank you.`);
    else if (status === "not_sent_test_mode") setMessage("This test site only emails a few approved addresses, so no reminder was sent.");
    else if (status === "closed") setMessage("This application is closed, so reminders can no longer be sent.");
    else setMessage("We could not send that reminder just now. Please try again later.");
  }

  const items: ChecklistItem[] = rows.map((r) => {
    const label = `${r.kind === "transcript" ? "Transcript" : "Recommendation letter"}${r.entered_name ? ` from ${r.entered_name}` : ""}`;
    const sent = r.last_sent_at ? new Date(r.last_sent_at).getTime() : null;
    if (r.state === "uploaded") {
      return { id: r.id, label, tone: "done", note: `Received${r.uploaded_at ? ` on ${formatDay(r.uploaded_at)}` : ""}` };
    }
    if (r.state === "problem") {
      return { id: r.id, label, tone: "alert", note: "There is a problem with what we received. Please ask them to send it again." };
    }
    if (sent === null) {
      return { id: r.id, label, tone: "waiting", note: "Not emailed yet. We email them once this part is complete." };
    }
    const waitedAWeek = Date.now() - sent >= WEEK_MS;
    return {
      id: r.id,
      label,
      tone: "waiting",
      note: waitedAWeek ? `Still waiting. We last emailed them on ${formatDay(r.last_sent_at)}.` : `Waiting. We emailed them on ${formatDay(r.last_sent_at)}.`,
      action:
        waitedAWeek && !locked ? (
          <Button variant="secondary" onClick={() => void onNudge(r)} disabled={busyId === r.id}>
            {busyId === r.id ? "Sending…" : "Send a reminder"}
          </Button>
        ) : undefined,
    };
  });

  return (
    <div className="card stack-tight">
      <h2 style={{ margin: 0 }}>Papers from other people</h2>
      <p className="small muted">You can see whether each one has arrived. You cannot see what a letter says.</p>
      <Checklist items={items} label="Papers from other people" />
      <p className="small" role="status" aria-live="polite">
        {message}
      </p>
    </div>
  );
}
