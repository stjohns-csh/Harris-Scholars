import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ButtonLink } from "../components/Button";
import { PlainBadge, StatusBadge, TrackBadge } from "../components/StatusBadge";
import { ArrowIcon } from "./icons";
import { Progress } from "./Progress";
import { ReviewShell, reviewName } from "./RequireReviewer";
import { useMyApplications, useMyScores, useReviewTarget } from "./useReview";

type Filter = "all" | "wait" | "prog" | "done";

/** The reviewer's own applications, and where they are with each. */
export function ReviewList() {
  const { apps, loading, problem } = useMyApplications();
  const { scores, loading: scoresLoading } = useMyScores();
  const { qs, readOnly } = useReviewTarget();
  const location = useLocation();
  const notice = (location.state as { notice?: string } | null)?.notice;
  const [filter, setFilter] = useState<Filter>("all");

  const stateOf = (id: string): Exclude<Filter, "all"> => (scores[id]?.submitted_at ? "done" : scores[id] ? "prog" : "wait");
  const sorted = [...apps].sort((a, b) => a.track.localeCompare(b.track) || a.applicant_number - b.applicant_number);
  const count = (f: Filter) => (f === "all" ? sorted.length : sorted.filter((a) => stateOf(a.id) === f).length);
  const shown = sorted.filter((a) => filter === "all" || stateOf(a.id) === filter);
  const next = sorted.find((a) => stateOf(a.id) === "prog") ?? sorted.find((a) => stateOf(a.id) === "wait");
  const done = count("done");
  const chips: { f: Filter; label: string }[] = [
    { f: "all", label: `All ${count("all")}` },
    { f: "wait", label: `Not started ${count("wait")}` },
    { f: "prog", label: `Started ${count("prog")}` },
    { f: "done", label: `Scored ${count("done")}` },
  ];

  return (
    <ReviewShell>
      <h1>{readOnly ? "Their applications" : "My applications"}</h1>
      {notice && (
        <p role="status" className="card">
          {notice}
        </p>
      )}
      {problem && (
        <p role="alert" style={{ color: "var(--alert-fg)" }}>
          {problem}
        </p>
      )}
      {(loading || scoresLoading) && <p role="status">One moment…</p>}
      {!loading && !problem && apps.length === 0 && <p>No applications have been assigned to you yet. The chair will let you know when they are ready.</p>}
      {apps.length > 0 && (
        <>
          <Progress done={done} total={apps.length} label={`${done} of ${apps.length} scored`} />
          {next && (
            <section className="card next-up">
              <div className="grow">
                <div className="kicker">{stateOf(next.id) === "prog" ? "PICK UP WHERE YOU LEFT OFF" : "NEXT UP"}</div>
                <div style={{ fontSize: "1.25rem", fontWeight: 600 }}>{reviewName(next)}</div>
              </div>
              <ButtonLink to={`/review/${next.id}${qs()}`}>
                {stateOf(next.id) === "prog" ? "Continue scoring" : "Start scoring"} <ArrowIcon />
              </ButtonLink>
            </section>
          )}
          <div className="chips" role="group" aria-label="Show">
            {chips.map((c) => (
              <button key={c.f} type="button" className="chip" aria-pressed={filter === c.f} onClick={() => setFilter(c.f)}>
                {c.label}
              </button>
            ))}
          </div>
          <section className="card" aria-label="Applications">
            {shown.length === 0 && <p>Nothing here yet.</p>}
            {shown.map((a) => {
              const s = scores[a.id];
              const st = stateOf(a.id);
              return (
                <div key={a.id} className="review-row">
                  <div className="name">
                    <Link to={`/review/${a.id}${qs()}`}>{reviewName(a)}</Link>
                  </div>
                  <div className="tags">
                    <TrackBadge>{a.track === "academic" ? "Academic track" : "Vocational track"}</TrackBadge>
                    {a.answers.episcopalAttends === "yes" && <PlainBadge>Episcopal church</PlainBadge>}
                  </div>
                  <div className="status">
                    {st === "done" ? <StatusBadge tone="done">{`Scored: ${s?.total ?? 0}`}</StatusBadge> : st === "prog" ? <StatusBadge tone="progress">Started, not finished</StatusBadge> : <StatusBadge tone="waiting">Not started</StatusBadge>}
                  </div>
                  <ButtonLink to={`/review/${a.id}${qs()}`} variant={st === "done" ? "secondary" : "primary"}>
                    {st === "done" ? "Review" : st === "prog" ? "Continue" : "Start"}
                  </ButtonLink>
                </div>
              );
            })}
          </section>
          <p className="hint">Applicants with an Episcopal church label are considered separately by the committee. The label is for your information and is not scored.</p>
        </>
      )}
    </ReviewShell>
  );
}
