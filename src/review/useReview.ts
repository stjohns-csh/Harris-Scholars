import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { useAuth } from "../auth/AuthProvider";
import type { ChairApp } from "../chair/useChair";
import type { RubricRow } from "./rubric";

export interface MyScore {
  application_id: string;
  values: Record<string, string>;
  qualifiers: Record<string, boolean>;
  comment: string | null;
  total: number | null;
  submitted_at: string | null;
}

export type Round = 1 | 2;

/**
 * Who the reviewer screens are showing, and for which round.
 * Normally that is the signed-in reader. The chair (or an administrator) can open a reader's view with ?as=<reader id>,
 * which is read-only. ?round=2 shows the second round; a reader with only second-round files lands there on their own.
 * Round two never shows anything from round one.
 */
export function useReviewTarget() {
  const { profile } = useAuth();
  const [params] = useSearchParams();
  const isChair = profile?.role === "chair" || profile?.role === "administrator";
  const asParam = params.get("as");
  const asId = isChair && asParam && asParam !== profile?.id ? asParam : null;
  const userId = asId ?? profile?.id;
  const [rounds, setRounds] = useState<number[] | null>(null);
  const [asName, setAsName] = useState<string | null>(null);
  useEffect(() => {
    if (!userId) return;
    let active = true;
    (async () => {
      const [a, n] = await Promise.all([
        supabase.from("assignments").select("round").eq("reviewer_id", userId),
        asId ? supabase.from("profiles").select("full_name, email").eq("id", asId).maybeSingle() : Promise.resolve({ data: null }),
      ]);
      if (!active) return;
      setRounds(Array.from(new Set(((a.data ?? []) as { round: number }[]).map((r) => r.round))).sort());
      const who = n.data as { full_name: string | null; email: string | null } | null;
      setAsName(who ? who.full_name?.trim() || who.email || "this reader" : null);
    })();
    return () => {
      active = false;
    };
  }, [userId, asId]);
  const param = params.get("round");
  const known = rounds ?? [];
  const round: Round = param === "2" ? 2 : param === "1" ? 1 : known.includes(1) || !known.includes(2) ? 1 : 2;
  /** The query string that keeps this view (reader and round) when moving between screens. */
  const qs = useCallback(
    (r: Round = round) => {
      const q = new URLSearchParams();
      if (asId) q.set("as", asId);
      if (r === 2) q.set("round", "2");
      else if (known.includes(2) && !known.includes(1)) q.set("round", "1");
      const t = q.toString();
      return t ? `?${t}` : "";
    },
    [asId, round, known],
  );
  return { userId, asId, asName, readOnly: asId !== null, round, rounds: known, ready: rounds !== null, qs };
}

export interface MyRank {
  application_id: string;
  track: "academic" | "vocational";
  position: number;
  preferred: boolean;
}

/** The rubric rows for one cycle and track, in order. */
export function useRubric(cycleId: string | undefined, track: string | undefined) {
  const [rows, setRows] = useState<RubricRow[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!cycleId || !track) return;
    let active = true;
    (async () => {
      const { data } = await supabase
        .from("rubric_rows")
        .select("id, key, label, hint, options, points, max_points, sort, is_draft")
        .eq("cycle_id", cycleId)
        .eq("track", track)
        .order("sort", { ascending: true });
      if (!active) return;
      setRows((data ?? []) as RubricRow[]);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [cycleId, track]);
  return { rows, loading };
}

/** This reviewer's own saved scores (round one). The database only ever returns their own. */
export function useMyScores() {
  const { userId, round, ready } = useReviewTarget();
  const [scores, setScores] = useState<Record<string, MyScore>>({});
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    if (!userId || !ready) return;
    const { data } = await supabase
      .from("scores")
      .select("application_id, values, qualifiers, comment, total, submitted_at")
      .eq("round", round)
      .eq("reviewer_id", userId);
    const map: Record<string, MyScore> = {};
    for (const s of (data ?? []) as MyScore[]) map[s.application_id] = s;
    setScores(map);
    setLoading(false);
  }, [userId, round, ready]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { scores, loading, reload };
}

export function useMyScore(applicationId: string | undefined) {
  const { userId, round, ready } = useReviewTarget();
  const [score, setScore] = useState<MyScore | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!applicationId || !userId || !ready) return;
    let active = true;
    (async () => {
      const { data } = await supabase
        .from("scores")
        .select("application_id, values, qualifiers, comment, total, submitted_at")
        .eq("application_id", applicationId)
        .eq("round", round)
        .eq("reviewer_id", userId)
        .maybeSingle();
      if (!active) return;
      setScore((data as MyScore | null) ?? null);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [applicationId, userId, round, ready]);
  return { score, loading, setScore };
}

export function useMyRanks() {
  const userId = useAuth().profile?.id;
  const { round, ready } = useReviewTarget();
  const [ranks, setRanks] = useState<MyRank[]>([]);
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    if (!userId || !ready) return;
    const { data } = await supabase.from("rankings").select("application_id, track, position, preferred").eq("round", round).eq("reviewer_id", userId);
    setRanks((data ?? []) as MyRank[]);
    setLoading(false);
  }, [userId, round, ready]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { ranks, loading, reload };
}

/** The applications assigned to this person for the round on screen, ready for review, minus any they marked "I know this applicant". */
export function useMyApplications() {
  const { userId, round, ready } = useReviewTarget();
  const [apps, setApps] = useState<ChairApp[]>([]);
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    if (!userId || !ready) return;
    let active = true;
    (async () => {
      const [asg, con] = await Promise.all([
        supabase.from("assignments").select("application_id").eq("reviewer_id", userId).eq("round", round),
        supabase.from("conflicts").select("application_id").eq("reviewer_id", userId),
      ]);
      if (!active) return;
      if (asg.error) {
        setProblem("We could not load your applications. Please try again in a moment.");
        setLoading(false);
        return;
      }
      const hidden = new Set(((con.data ?? []) as { application_id: string }[]).map((c) => c.application_id));
      const ids = ((asg.data ?? []) as { application_id: string }[]).map((a) => a.application_id).filter((id) => !hidden.has(id));
      if (ids.length === 0) {
        setApps([]);
        setLoading(false);
        return;
      }
      const { data, error } = await supabase
        .from("applications")
        .select("id, applicant_number, cycle_id, track, status, answers, essay, guardian_email, submitted_at, problem_message")
        .in("id", ids)
        .eq("status", "ready_for_review");
      if (!active) return;
      if (error) setProblem("We could not load your applications. Please try again in a moment.");
      setApps((data ?? []) as ChairApp[]);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [userId, round, ready]);
  return { apps, loading, problem };
}
