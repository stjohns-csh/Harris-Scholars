import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { StatusBadge, TrackBadge } from "../components/StatusBadge";
import { Progress } from "../review/Progress";
import { AssignControl } from "./AssignControl";
import { ChairShell } from "./RequireChair";
import { applicantName, useChairApplications } from "./useChair";
import { ROUND_LABEL, useAssignments, type Round } from "./useAssignments";

type Track = "all" | "academic" | "vocational";
type Show = "all" | "needs" | "picks";

/** The chair assigns readers to files in each round, and sees how far every reader has got. */
export function ChairAssignments() {
  const { apps, loading: appsLoading, problem: appsProblem } = useChairApplications();
  const data = useAssignments();
  const [round, setRound] = useState<Round>(1);
  const [track, setTrack] = useState<Track>("all");
  const [show, setShow] = useState<Show>("all");

  // The second round has its own accent color (see tokens.css).
  useEffect(() => {
    if (round === 2) document.body.dataset.round = "2";
    return () => {
      delete document.body.dataset.round;
    };
  }, [round]);

  const ready = apps.filter((a) => a.status === "ready_for_review");
  const notReady = apps.length - ready.length;
  const inTrack = ready.filter((a) => track === "all" || a.track === track);
  const needing = inTrack.filter((a) => data.forApplication(a.id, round).length === 0);
  const picked = inTrack
    .filter((a) => data.firstRound[a.id])
    .sort((a, b) => data.firstRound[b.id].readers - data.firstRound[a.id].readers || data.firstRound[a.id].averagePlace - data.firstRound[b.id].averagePlace);
  const shown = show === "needs" ? needing : show === "picks" ? picked : inTrack;
  const chooseRound = (r: Round) => {
    setRound(r);
    setShow(r === 2 ? "picks" : "all");
  };
  const loading = appsLoading || data.loading;
  const problem = appsProblem ?? data.problem;
  const active = data.readers.filter((r) => data.progress(r, round).assigned > 0);
  const idle = data.readers.filter((r) => data.progress(r, round).assigned === 0);

  return (
    <ChairShell>
      <h1>Readers{round === 2 && <span className="round-tag" style={{ marginLeft: 12, verticalAlign: "middle" }}>Second round</span>}</h1>
      <p className="lede">Choose who reads each file in each round, and see how far everyone has got. A reader sees a file only when it is ready for review and has been assigned to them.</p>
      {problem && (
        <p role="alert" style={{ color: "var(--alert-fg)" }}>
          {problem}
        </p>
      )}
      {loading && <p role="status">One moment…</p>}
      {!loading && (
        <>
          <div className="chips" role="group" aria-label="Round">
            {([1, 2] as Round[]).map((r) => (
              <button key={r} type="button" className="chip" aria-pressed={round === r} onClick={() => chooseRound(r)}>
                {ROUND_LABEL[r]}
              </button>
            ))}
          </div>

          <section aria-labelledby="progress-h" className="stack">
            <h2 id="progress-h" style={{ margin: 0 }}>
              How the readers are doing: {ROUND_LABEL[round].toLowerCase()}
            </h2>
            {active.length === 0 && <p>No one has been given a file in this round yet.</p>}
            {active.length > 0 && (
              <div className="card">
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th scope="col">Reader</th>
                        <th scope="col">Progress</th>
                        <th scope="col">Status</th>
                        <th scope="col">Top picks saved</th>
                      </tr>
                    </thead>
                    <tbody>
                      {active.map((r) => {
                        const p = data.progress(r, round);
                        const readable = p.assigned - p.hidden - p.waitingToSignIn;
                        const label = `${p.scored} of ${readable} scored`;
                        return (
                          <tr key={r.key}>
                            <th scope="row">{r.name}</th>
                            <td>
                              {p.waitingToSignIn > 0 && readable === 0 ? (
                                <span className="hint">{p.waitingToSignIn} waiting for first sign-in</span>
                              ) : (
                                <>
                                  <Progress done={p.scored} total={readable} label={label} />
                                  <div className="hint">
                                    {p.started} started, {p.notStarted} not started
                                    {p.hidden > 0 ? `, ${p.hidden} hidden (knows applicant)` : ""}
                                    {p.waitingToSignIn > 0 ? `, ${p.waitingToSignIn} waiting for first sign-in` : ""}
                                  </div>
                                </>
                              )}
                            </td>
                            <td>
                              {p.waitingToSignIn === p.assigned ? (
                                <StatusBadge tone="waiting">Not signed in yet</StatusBadge>
                              ) : readable > 0 && p.scored === readable ? (
                                <StatusBadge tone="done">All scored</StatusBadge>
                              ) : p.scored + p.started > 0 ? (
                                <StatusBadge tone="progress">In progress</StatusBadge>
                              ) : (
                                <StatusBadge tone="waiting">Not started</StatusBadge>
                              )}
                            </td>
                            <td>{r.userId ? p.picks : "Not yet"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            {idle.length > 0 && <p className="hint">No files yet in this round: {idle.map((r) => r.name).join(", ")}.</p>}
          </section>

          <section aria-labelledby="files-h" className="stack">
            <h2 id="files-h" style={{ margin: 0 }}>
              Files and their readers
            </h2>
            <div className="row">
              <div className="chips" role="group" aria-label="Track">
                {(["all", "academic", "vocational"] as Track[]).map((t) => (
                  <button key={t} type="button" className="chip" aria-pressed={track === t} onClick={() => setTrack(t)}>
                    {t === "all" ? "All tracks" : t === "academic" ? "Academic" : "Vocational"}
                  </button>
                ))}
              </div>
              <div className="chips" role="group" aria-label="Show">
                {round === 2 && (
                  <button type="button" className="chip" aria-pressed={show === "picks"} onClick={() => setShow("picks")}>
                    {`First-round top picks (${picked.length})`}
                  </button>
                )}
                <button type="button" className="chip" aria-pressed={show === "all"} onClick={() => setShow("all")}>
                  All files
                </button>
                <button type="button" className="chip" aria-pressed={show === "needs"} onClick={() => setShow("needs")}>
                  {`Needs a reader (${needing.length})`}
                </button>
              </div>
            </div>
            {notReady > 0 && <p className="hint">{notReady} {notReady === 1 ? "application is" : "applications are"} not ready for review yet and not listed here.</p>}
            {shown.length === 0 && <p>{show === "needs" ? "Every file in this round has a reader." : show === "picks" ? "No first-round top picks have been saved yet." : "No applications are ready for review yet."}</p>}
            {shown.map((a) => (
              <div key={a.id} id={`app-${a.id}`} className="assign-app">
                <div className="row assign-app-head">
                  <Link to={`/chair/applications/${a.id}`}>
                    <strong>{applicantName(a)}</strong>
                  </Link>
                  <TrackBadge>{a.track === "academic" ? "Academic" : "Vocational"}</TrackBadge>
                  {round === 2 && data.firstRound[a.id] && (
                    <span className="hint">
                      First round: on {data.firstRound[a.id].readers} {data.firstRound[a.id].readers === 1 ? "reader's" : "readers'"} lists, {data.firstRound[a.id].bring} to bring
                      {data.totalsFor(a.id, 1).length > 0 ? `, scores ${data.totalsFor(a.id, 1).join(", ")}` : ""}
                    </span>
                  )}
                </div>
                <AssignControl appId={a.id} round={round} data={data} />
              </div>
            ))}
          </section>
        </>
      )}
    </ChairShell>
  );
}
