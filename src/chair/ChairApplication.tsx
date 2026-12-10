import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Button, ButtonLink } from "../components/Button";
import { StatusBadge, TrackBadge } from "../components/StatusBadge";
import { formatDay } from "../lib/dates";
import { wordCount } from "../application/schema";
import { ApplicantDangerZone } from "./ApplicantDangerZone";
import { AnswerList } from "./AnswerList";
import { FaithCard } from "./FaithCard";
import { ApplicantScores } from "./ApplicantScores";
import { AssignControl } from "./AssignControl";
import { applicantDetailCsv, downloadText } from "./exportCsv";
import { useAssignments } from "./useAssignments";
import { ChairShell } from "./RequireChair";
import { STATUS_LABEL, applicantName, useChairApplication } from "./useChair";

function kindLabel(kind: string): string {
  if (kind === "transcript") return "Transcript";
  if (kind === "letter") return "Recommendation letter";
  if (kind === "resume") return "Resume";
  return "Other file";
}

/** Everything one applicant has sent, in one place: answers, essay, transcript and letters. */
export function ChairApplication() {
  const { id } = useParams();
  const { app, requests, files, loading, problem } = useChairApplication(id);
  const assignments = useAssignments();
  const [downloadProblem, setDownloadProblem] = useState(false);
  async function download() {
    setDownloadProblem(false);
    try {
      const { fileName, csv } = await applicantDetailCsv(app!.id);
      downloadText(fileName, csv);
    } catch {
      setDownloadProblem(true);
    }
  }

  if (loading || !app) {
    return (
      <ChairShell>
        <p>
          <Link to="/chair">← All applications</Link>
        </p>
        {problem ? <p role="alert">{problem}</p> : <p role="status">One moment…</p>}
      </ChairShell>
    );
  }
  const s = STATUS_LABEL[app.status] ?? { label: app.status, tone: "waiting" as const };
  const guardian = app.guardian_email?.trim() ?? "";

  return (
    <ChairShell>
      <p>
        <Link to="/chair">← All applications</Link>
      </p>
      <h1>{applicantName(app)}</h1>
      <div className="row">
        <TrackBadge>{app.track === "academic" ? "Academic track" : "Vocational track"}</TrackBadge>
        <StatusBadge tone={s.tone}>{s.label}</StatusBadge>
        {app.submitted_at && <span>Submitted {formatDay(app.submitted_at)}</span>}
      </div>
      <div className="row">
        <ButtonLink to={`/chair/applications/${app.id}/print`} variant="secondary">
          Print the whole application
        </ButtonLink>
        <Button variant="secondary" onClick={() => void download()}>
          Download all data (spreadsheet)
        </Button>
        <ButtonLink to={`/chair/messages?application=${app.id}`} variant="secondary">
          Email this applicant
        </ButtonLink>
      </div>
      {downloadProblem && <p role="alert">We could not prepare the spreadsheet. Please try again in a moment.</p>}
      {guardian !== "" && <p className="hint">Parent or guardian email on file: {guardian}</p>}

      <FaithCard answers={app.answers} />

      <ApplicantScores app={app} />

      <section className="card stack" aria-labelledby="readers-h">
        <h2 id="readers-h" style={{ margin: 0 }}>
          Readers
        </h2>
        {app.status !== "ready_for_review" && <p className="hint">Readers can open this file only once it is ready for review.</p>}
        <AssignControl appId={app.id} round={1} data={assignments} />
        <AssignControl appId={app.id} round={2} data={assignments} />
      </section>

      <section className="card stack">
        <h2 style={{ margin: 0 }}>Transcript and letters</h2>
        {requests.length === 0 && <p>No one has been asked to send papers yet.</p>}
        <ul className="plain-list">
          {requests.map((r) => {
            const label = `${kindLabel(r.kind)}${r.entered_name ? ` from ${r.entered_name}` : ""}`;
            const state = r.state === "uploaded" ? `Received ${formatDay(r.uploaded_at) ?? ""}` : r.state === "problem" ? "There is a problem with what we received" : r.last_sent_at ? `Waiting. Last emailed ${formatDay(r.last_sent_at)}` : "Not emailed yet";
            return (
              <li key={r.id}>
                <strong>{label}</strong>
                <br />
                {state}
              </li>
            );
          })}
        </ul>
        {files.length > 0 && <h3 style={{ margin: 0 }}>Files</h3>}
        <ul className="plain-list">
          {files.map((f) => (
            <li key={f.id}>
              {f.url ? (
                <a href={f.url} target="_blank" rel="noopener noreferrer">
                  {kindLabel(f.kind)}: {f.original_name || "open file"}
                </a>
              ) : (
                <span>
                  {kindLabel(f.kind)}: {f.original_name || "file"} (we could not make a link)
                </span>
              )}
              {f.blank_flag && <span className="hint"> This file is very small and may be blank. Please check it.</span>}
            </li>
          ))}
        </ul>
        <p className="hint">Links open the original file and stop working after an hour. Reload the page for fresh links.</p>
      </section>

      <section className="card stack">
        <h2 style={{ margin: 0 }}>Essay</h2>
        {app.essay ? (
          <>
            <p className="hint">{wordCount(app.essay)} words</p>
            <div className="essay-text">
              {app.essay.split(/\n{2,}/).map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          </>
        ) : (
          <p>No essay has been entered yet.</p>
        )}
      </section>

      <AnswerList answers={app.answers} />

      <ApplicantDangerZone app={app} />
    </ChairShell>
  );
}
