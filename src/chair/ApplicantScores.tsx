import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { StatusBadge } from "../components/StatusBadge";
import { supabase } from "../lib/supabase";
import { QUALIFIERS, maxOf } from "../review/rubric";
import { useRubric } from "../review/useReview";
import type { ChairApp } from "./useChair";
import { ROUND_LABEL, type Round } from "./useAssignments";

interface Row {
  reviewer_id: string;
  round: number;
  values: Record<string, string>;
  qualifiers: Record<string, boolean>;
  comment: string | null;
  total: number | null;
  submitted_at: string | null;
}

/** Every reader's score for one applicant, round by round. Only the chair and administrator ever see this card. */
export function ApplicantScores({ app }: { app: ChairApp }) {
  const { rows: rubric } = useRubric(app.cycle_id, app.track);
  const [scores, setScores] = useState<Row[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data, error } = await supabase.from("scores").select("reviewer_id, round, values, qualifiers, comment, total, submitted_at").eq("application_id", app.id).order("round", { ascending: true });
      if (!active) return;
      if (error) {
        setProblem(true);
        setLoading(false);
        return;
      }
      const list = (data ?? []) as Row[];
      const ids = Array.from(new Set(list.map((s) => s.reviewer_id)));
      const { data: people } = ids.length ? await supabase.from("profiles").select("id, full_name, email").in("id", ids) : { data: [] };
      if (!active) return;
      const map: Record<string, string> = {};
      for (const p of (people ?? []) as { id: string; full_name: string | null; email: string | null }[]) map[p.id] = p.full_name?.trim() || p.email || "Reader";
      setNames(map);
      setScores(list);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [app.id]);

  const max = maxOf(rubric);
  return (
    <section className="card stack" aria-labelledby="scores-h">
      <h2 id="scores-h" style={{ margin: 0 }}>
        Scores from the readers
      </h2>
      <p className="hint" style={{ margin: 0 }}>
        Only you can see these. Readers see only their own score, and second-round readers never see anything from the first round. Totals are provisional until the committee settles the weighting.
      </p>
      {loading && <p role="status">One moment…</p>}
      {problem && <p role="alert">We could not load the scores. Please try again in a moment.</p>}
      {!loading && !problem && scores.length === 0 && <p>No reader has started scoring this application.</p>}
      {([1, 2] as Round[]).map((round) => {
        const mine = scores.filter((s) => s.round === round);
        if (mine.length === 0) return null;
        return (
          <div key={round} className="stack">
            <h3 style={{ margin: 0 }}>{ROUND_LABEL[round]}</h3>
            {mine.map((s) => (
              <div key={s.reviewer_id} className="group score-detail">
                <div className="assign-row">
                  <strong className="grow">{names[s.reviewer_id] ?? "Reader"}</strong>
                  {s.submitted_at ? <StatusBadge tone="done">Scored</StatusBadge> : <StatusBadge tone="progress">Started</StatusBadge>}
                  <span>
                    Total {s.total ?? 0}
                    {max > 0 ? ` of ${max}` : ""}
                  </span>
                  <Link className="btn btn-secondary" to={`/review/${app.id}?as=${s.reviewer_id}${round === 2 ? "&round=2" : ""}`}>
                    See their view
                  </Link>
                </div>
                {rubric.map((r) => (
                  <div key={r.key} className="assign-row">
                    <span className="grow">{r.label}</span>
                    <strong>{s.values?.[r.key] ?? "Not scored"}</strong>
                  </div>
                ))}
                {QUALIFIERS.some((q) => s.qualifiers?.[q.key] !== undefined) && (
                  <div className="assign-row">
                    <span className="grow">Eligibility checks</span>
                    <span>{QUALIFIERS.map((q) => `${q.label}: ${s.qualifiers?.[q.key] ? "Yes" : "No"}`).join("; ")}</span>
                  </div>
                )}
                <div className="assign-row">
                  <span className="grow" style={{ whiteSpace: "pre-wrap" }}>
                    <span className="hint">Comment: </span>
                    {s.comment?.trim() ? s.comment : "None"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        );
      })}
    </section>
  );
}
