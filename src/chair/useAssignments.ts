import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";

export type Round = 1 | 2;
export const ROUND_LABEL: Record<Round, string> = { 1: "First round", 2: "Second round" };

/** Someone who can read files: a signed-in committee member, or a person on the staff list who has not signed in yet. */
export interface Reader {
  /** "u:<user id>" for a signed-in person, "e:<email>" for someone who has not signed in yet. */
  key: string;
  userId: string | null;
  email: string | null;
  name: string;
}

export type PlacementState = "scored" | "started" | "waiting" | "hidden" | "not_signed_in";

export interface Placement {
  reader: Reader;
  round: Round;
  application_id: string;
  state: PlacementState;
  /** The assignments row, or null while the person has not signed in yet. */
  assignmentId: string | null;
}

export const PLACEMENT_LABEL: Record<PlacementState, { label: string; tone: "done" | "progress" | "waiting" | "alert" }> = {
  scored: { label: "Scored", tone: "done" },
  started: { label: "Started", tone: "progress" },
  waiting: { label: "Not started", tone: "waiting" },
  hidden: { label: "Hidden: knows applicant", tone: "alert" },
  not_signed_in: { label: "Not signed in yet", tone: "waiting" },
};

export interface ReaderProgress {
  assigned: number;
  hidden: number;
  scored: number;
  started: number;
  notStarted: number;
  waitingToSignIn: number;
  picks: number;
}

interface ProfileRow {
  id: string;
  role: string;
  full_name: string | null;
  email: string | null;
}
interface InviteRow {
  email: string;
  role: string;
  full_name: string | null;
}
interface AssignmentRow {
  id: string;
  application_id: string;
  reviewer_id: string;
  round: number;
}
interface PendingRow {
  application_id: string;
  reviewer_email: string;
  round: number;
}
interface ScoreRow {
  application_id: string;
  reviewer_id: string;
  round: number;
  total: number | null;
  submitted_at: string | null;
}
interface RankRow {
  application_id: string;
  reviewer_id: string;
  round: number;
  position: number;
  preferred: boolean;
}

/** How the first-round readers' top-pick lists treat one file. */
export interface FirstRoundPick {
  /** How many readers put it on their list. */
  readers: number;
  /** How many of them also chose to bring it to the meeting. */
  bring: number;
  /** Average place on their lists (1 is best). */
  averagePlace: number;
}

/** Everything the chair needs to assign readers and to see how far each reader has got. */
export function useAssignments() {
  const [readers, setReaders] = useState<Reader[]>([]);
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [pending, setPending] = useState<PendingRow[]>([]);
  const [scores, setScores] = useState<ScoreRow[]>([]);
  const [conflicts, setConflicts] = useState<Set<string>>(new Set());
  const [picks, setPicks] = useState<Record<string, number>>({});
  const [firstRound, setFirstRound] = useState<Record<string, FirstRoundPick>>({});
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [p, inv, a, pa, s, c, r] = await Promise.all([
      supabase.from("profiles").select("id, role, full_name, email").in("role", ["reviewer", "chair", "administrator"]),
      supabase.from("staff_invites").select("email, role, full_name"),
      supabase.from("assignments").select("id, application_id, reviewer_id, round"),
      supabase.from("pending_assignments").select("application_id, reviewer_email, round"),
      supabase.from("scores").select("application_id, reviewer_id, round, total, submitted_at"),
      supabase.from("conflicts").select("reviewer_id, application_id"),
      supabase.from("rankings").select("application_id, reviewer_id, round, position, preferred"),
    ]);
    if (p.error || inv.error || a.error || pa.error || s.error || c.error || r.error) {
      setProblem("We could not load the assignments. Please try again in a moment.");
      setLoading(false);
      return;
    }
    const profiles = (p.data ?? []) as ProfileRow[];
    const signedInEmails = new Set(profiles.map((x) => (x.email ?? "").toLowerCase()).filter(Boolean));
    const list: Reader[] = profiles.map((x) => ({
      key: `u:${x.id}`,
      userId: x.id,
      email: x.email,
      name: x.full_name?.trim() || x.email || "Committee member",
    }));
    for (const i of (inv.data ?? []) as InviteRow[]) {
      if (signedInEmails.has(i.email.toLowerCase())) continue;
      list.push({ key: `e:${i.email.toLowerCase()}`, userId: null, email: i.email.toLowerCase(), name: i.full_name?.trim() || i.email });
    }
    list.sort((x, y) => x.name.localeCompare(y.name));
    const tally: Record<string, number> = {};
    const first: Record<string, { n: number; bring: number; sum: number }> = {};
    for (const row of (r.data ?? []) as RankRow[]) {
      const k = `${row.reviewer_id}:${row.round}`;
      tally[k] = (tally[k] ?? 0) + 1;
      if (row.round === 1) {
        const f = first[row.application_id] ?? { n: 0, bring: 0, sum: 0 };
        f.n += 1;
        f.sum += row.position;
        if (row.preferred) f.bring += 1;
        first[row.application_id] = f;
      }
    }
    const firstPicks: Record<string, FirstRoundPick> = {};
    for (const [id, f] of Object.entries(first)) firstPicks[id] = { readers: f.n, bring: f.bring, averagePlace: f.sum / f.n };
    setFirstRound(firstPicks);
    setReaders(list);
    setAssignments((a.data ?? []) as AssignmentRow[]);
    setPending((pa.data ?? []) as PendingRow[]);
    setScores((s.data ?? []) as ScoreRow[]);
    setConflicts(new Set(((c.data ?? []) as { reviewer_id: string; application_id: string }[]).map((x) => `${x.reviewer_id}:${x.application_id}`)));
    setPicks(tally);
    setProblem(null);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const byKey = useMemo(() => new Map(readers.map((r) => [r.key, r])), [readers]);

  const placements = useMemo(() => {
    const scoreOf = new Map(scores.map((s) => [`${s.reviewer_id}:${s.application_id}:${s.round}`, s]));
    const out: Placement[] = [];
    for (const a of assignments) {
      const reader = byKey.get(`u:${a.reviewer_id}`);
      if (!reader) continue;
      const round = (a.round === 2 ? 2 : 1) as Round;
      const sc = scoreOf.get(`${a.reviewer_id}:${a.application_id}:${a.round}`);
      const state: PlacementState = conflicts.has(`${a.reviewer_id}:${a.application_id}`) ? "hidden" : sc?.submitted_at ? "scored" : sc ? "started" : "waiting";
      out.push({ reader, round, application_id: a.application_id, state, assignmentId: a.id });
    }
    for (const p of pending) {
      const reader = byKey.get(`e:${p.reviewer_email}`);
      if (!reader) continue;
      out.push({ reader, round: (p.round === 2 ? 2 : 1) as Round, application_id: p.application_id, state: "not_signed_in", assignmentId: null });
    }
    return out;
  }, [assignments, pending, scores, conflicts, byKey]);

  const forApplication = useCallback((appId: string, round: Round) => placements.filter((p) => p.application_id === appId && p.round === round), [placements]);

  const progress = useCallback(
    (reader: Reader, round: Round): ReaderProgress => {
      const mine = placements.filter((p) => p.reader.key === reader.key && p.round === round);
      const count = (s: PlacementState) => mine.filter((p) => p.state === s).length;
      return {
        assigned: mine.length,
        hidden: count("hidden"),
        scored: count("scored"),
        started: count("started"),
        notStarted: count("waiting"),
        waitingToSignIn: count("not_signed_in"),
        picks: reader.userId ? picks[`${reader.userId}:${round}`] ?? 0 : 0,
      };
    },
    [placements, picks],
  );

  /** Submitted totals for one file in one round, as the chair sees them. Never shown to readers. */
  const totalsFor = useCallback(
    (appId: string, round: Round) => scores.filter((s) => s.application_id === appId && s.round === round && s.submitted_at && s.total !== null).map((s) => Number(s.total)),
    [scores],
  );

  /** Whether this reader was given this file in the first round. */
  const readInFirstRound = useCallback((reader: Reader, appId: string) => placements.some((p) => p.round === 1 && p.application_id === appId && p.reader.key === reader.key), [placements]);

  /** Whether this reader has said "I know this applicant" for this file. They cannot be given it again. */
  const knows = useCallback((reader: Reader, appId: string) => (reader.userId ? conflicts.has(`${reader.userId}:${appId}`) : false), [conflicts]);

  const assign = useCallback(
    async (appId: string, readerKey: string, round: Round): Promise<boolean> => {
      const reader = byKey.get(readerKey);
      if (!reader) return false;
      setBusy(true);
      const res = reader.userId
        ? await supabase.from("assignments").insert({ application_id: appId, reviewer_id: reader.userId, round })
        : await supabase.from("pending_assignments").insert({ application_id: appId, reviewer_email: reader.email, round });
      setBusy(false);
      if (res.error) {
        setProblem(res.error.code === "23505" ? "That reader already has this file." : "We could not save that assignment. Please try again in a moment.");
        return false;
      }
      await load();
      return true;
    },
    [byKey, load],
  );

  const unassign = useCallback(
    async (p: Placement): Promise<boolean> => {
      setBusy(true);
      const res = p.assignmentId
        ? await supabase.from("assignments").delete().eq("id", p.assignmentId)
        : await supabase.from("pending_assignments").delete().eq("application_id", p.application_id).eq("reviewer_email", p.reader.email ?? "").eq("round", p.round);
      setBusy(false);
      if (res.error) {
        setProblem("We could not remove that assignment. Please try again in a moment.");
        return false;
      }
      await load();
      return true;
    },
    [load],
  );

  return { readers, placements, forApplication, progress, knows, firstRound, totalsFor, readInFirstRound, assign, unassign, loading, problem, busy, reload: load, clearProblem: () => setProblem(null) };
}

export type Assignments = ReturnType<typeof useAssignments>;
