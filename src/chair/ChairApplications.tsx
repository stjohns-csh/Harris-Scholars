import { Link } from "react-router-dom";
import { StatusBadge, TrackBadge } from "../components/StatusBadge";
import { formatDay } from "../lib/dates";
import { useAssignments } from "./useAssignments";
import { ChairShell } from "./RequireChair";
import { STATUS_LABEL, applicantName, useChairApplications } from "./useChair";

/** The chair's list of every application, with status and how many papers have arrived. */
export function ChairApplications() {
  const { apps, papers, loading, problem } = useChairApplications();
  const data = useAssignments();
  return (
    <ChairShell>
      <h1>Applications</h1>
      {problem && <p role="alert" style={{ color: "var(--alert-fg)" }}>{problem}</p>}
      {loading && <p role="status">One moment…</p>}
      {!loading && !problem && apps.length === 0 && <p>No applications have been started yet.</p>}
      {apps.length > 0 && (
        <div className="card">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Applicant</th>
                  <th scope="col">Track</th>
                  <th scope="col">Status</th>
                  <th scope="col">Papers from others</th>
                  <th scope="col">Readers</th>
                  <th scope="col">Scores</th>
                  <th scope="col">Submitted</th>
                </tr>
              </thead>
              <tbody>
                {apps.map((a) => {
                  const s = STATUS_LABEL[a.status] ?? { label: a.status, tone: "waiting" as const };
                  const p = papers[a.id];
                  return (
                    <tr key={a.id}>
                      <th scope="row">
                        <Link to={`/chair/applications/${a.id}`}>{applicantName(a)}</Link>
                      </th>
                      <td>
                        <TrackBadge>{a.track === "academic" ? "Academic" : "Vocational"}</TrackBadge>
                      </td>
                      <td>
                        <StatusBadge tone={s.tone}>{s.label}</StatusBadge>
                      </td>
                      <td>{p ? `${p.received} of ${p.total} received` : "None requested yet"}</td>
                      <td>
                        {a.status === "ready_for_review" ? (
                          <Link to={`/chair/assignments#app-${a.id}`}>
                            First: {data.forApplication(a.id, 1).length}, second: {data.forApplication(a.id, 2).length}
                          </Link>
                        ) : (
                          <span className="hint">Not ready yet</span>
                        )}
                      </td>
                      <td>
                        {[1, 2].map((r) => {
                          const t = data.totalsFor(a.id, r as 1 | 2);
                          return (
                            <div key={r} className="hint">
                              {r === 1 ? "First" : "Second"}: {t.length ? t.join(", ") : "none yet"}
                            </div>
                          );
                        })}
                      </td>
                      <td>{formatDay(a.submitted_at) ?? "Not yet"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </ChairShell>
  );
}
