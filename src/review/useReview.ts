import { useCallback, useEffect, useState } from "react";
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
  const userId = useAuth().profile?.id;
  const [scores, setScores] = useState<Record<string, MyScore>>({});
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    if (!userId) return;
    const { data } = await supabase
      .from("scores")
      .select("application_id, values, qualifiers, comment, total, submitted_at")
      .eq("round", 1)
      .eq("reviewer_id", userId);
    const map: Record<string, MyScore> = {};
    for (const s of (data ?? []) as MyScore[]) map[s.application_id] = s;
    setScores(map);
    setLoading(false);
  }, [userId]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { scores, loading, reload };
}

export function useMyScore(applicationId: string | undefined) {
  const userId = useAuth().profile?.id;
  const [score, setScore] = useState<MyScore | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!applicationId || !userId) return;
    let active = true;
    (async () => {
      const { data } = await supabase
        .from("scores")
        .select("application_id, values, qualifiers, comment, total, submitted_at")
        .eq("application_id", applicationId)
        .eq("round", 1)
        .eq("reviewer_id", userId)
        .maybeSingle();
      if (!active) return;
      setScore((data as MyScore | null) ?? null);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [applicationId, userId]);
  return { score, loading, setScore };
}

export function useMyRanks() {
  const userId = useAuth().profile?.id;
  const [ranks, setRanks] = useState<MyRank[]>([]);
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    if (!userId) return;
    const { data } = await supabase.from("rankings").select("application_id, track, position, preferred").eq("round", 1).eq("reviewer_id", userId);
    setRanks((data ?? []) as MyRank[]);
    setLoading(false);
  }, [userId]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { ranks, loading, reload };
}

/** The applications assigned to this person for round one, ready for review, minus any they marked "I know this applicant". */
export function useMyApplications() {
  const { profile } = useAuth();
  const userId = profile?.id;
  const [apps, setApps] = useState<ChairApp[]>([]);
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    if (!userId) return;
    let active = true;
    (async () => {
      const [asg, con] = await Promise.all([
        supabase.from("assignments").select("application_id").eq("reviewer_id", userId).eq("round", 1),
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
  }, [userId]);
  return { apps, loading, problem };
}
