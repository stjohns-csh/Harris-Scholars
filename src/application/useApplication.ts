import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import type { Answers } from "./schema";

export interface Cycle {
  id: string;
  year: number;
  is_open: boolean;
  opens_at: string | null;
  deadline_at: string;
  fix_window_ends_at: string | null;
}

export interface ApplicationRow {
  id: string;
  track: "academic" | "vocational";
  status: string;
  answers: Answers;
  guardian_email: string | null;
  essay: string | null;
  pledge_name: string | null;
  pledge_signed_at: string | null;
  submitted_at: string | null;
  problem_message: string | null;
}

const APPLICATION_COLUMNS = "id, track, status, answers, guardian_email, essay, pledge_name, pledge_signed_at, submitted_at, problem_message";

/** The essay lives in its own column in the database; the form sees it as one more answer. */
function withEssay(row: ApplicationRow): ApplicationRow {
  const answers = { ...((row.answers ?? {}) as Answers) };
  if (row.essay) answers.essay = row.essay;
  return { ...row, answers };
}

export type SaveState = "idle" | "saving" | "saved" | "error";

/**
 * Loads the signed-in student's application for the current cycle, and saves changes as they type.
 * The database rules decide what is allowed (for example, no new application while the cycle is closed),
 * so a refusal here is shown as a friendly message and never crashes the page.
 */
export function useApplication() {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  const [loading, setLoading] = useState(true);
  const [cycle, setCycle] = useState<Cycle | null>(null);
  const [app, setApp] = useState<ApplicationRow | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("idle");

  const pending = useRef<{ answers: Answers; guardianEmail: string | null; essay: string | null } | null>(null);
  const timer = useRef<number | null>(null);
  const appId = useRef<string | null>(null);
  const latest = useRef<ApplicationRow | null>(null);

  const commit = useCallback((row: ApplicationRow | null) => {
    latest.current = row;
    setApp(row);
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!userId) return;
      setLoading(true);
      const { data: cycles, error: cycleError } = await supabase
        .from("cycles")
        .select("id, year, is_open, opens_at, deadline_at, fix_window_ends_at")
        .order("year", { ascending: false })
        .limit(1);
      if (!active) return;
      if (cycleError || !cycles || cycles.length === 0) {
        setProblem("We could not load the application dates. Please try again in a moment.");
        setLoading(false);
        return;
      }
      const c = cycles[0] as Cycle;
      setCycle(c);
      const { data: existing, error: appError } = await supabase
        .from("applications")
        .select(APPLICATION_COLUMNS)
        .eq("cycle_id", c.id)
        .eq("student_id", userId)
        .maybeSingle();
      if (!active) return;
      if (appError) {
        setProblem("We could not load your application. Please try again in a moment.");
      } else if (existing) {
        const row = existing as ApplicationRow;
        appId.current = row.id;
        commit(withEssay(row));
      }
      setLoading(false);
    }
    load();
    return () => {
      active = false;
    };
  }, [userId, commit]);

  const flush = useCallback(async () => {
    const next = pending.current;
    const id = appId.current;
    if (!next || !id) return;
    pending.current = null;
    setSaveState("saving");
    const { error } = await supabase
      .from("applications")
      .update({ answers: next.answers, guardian_email: next.guardianEmail, essay: next.essay })
      .eq("id", id);
    if (error) {
      setSaveState("error");
      setProblem("We could not save just now. Your answers are still on this page. Please check your connection and try again.");
      // Keep the unsaved copy so the next change (or a retry) sends it again.
      if (!pending.current) pending.current = next;
    } else if (pending.current) {
      // More typing arrived while saving; the timer will send it.
      setSaveState("saving");
    } else {
      setSaveState("saved");
      setProblem(null);
    }
  }, []);

  // Save when the person leaves the page, too.
  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
      void flush();
    };
  }, [flush]);

  /** Change one or more answers. Saves a moment after the person stops typing. */
  const setAnswers = useCallback(
    (patch: Answers) => {
      const current = latest.current;
      if (!current) return;
      const merged: Answers = { ...current.answers, ...patch };
      // Never store the derived "_under18" helper.
      delete merged._under18;
      const guardian = typeof merged.guardianEmail === "string" && merged.guardianEmail.trim() !== "" ? merged.guardianEmail.trim() : null;
      // The essay has its own column (reviewers read it from there), so keep it out of the answers object.
      const essay = typeof merged.essay === "string" ? merged.essay : null;
      const stored: Answers = { ...merged };
      delete stored.essay;
      pending.current = { answers: stored, guardianEmail: guardian, essay: essay && essay.trim() !== "" ? essay : null };
      commit({ ...current, answers: merged, guardian_email: guardian });
      setSaveState("saving");
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), 800);
    },
    [flush, commit],
  );

  const retry = useCallback(() => void flush(), [flush]);

  /** Start a new draft. The database refuses this while the cycle is closed. */
  const start = useCallback(
    async (track: "academic" | "vocational") => {
      if (!cycle || !userId) return;
      setProblem(null);
      const { data, error } = await supabase
        .from("applications")
        .insert({ cycle_id: cycle.id, student_id: userId, track, status: "draft", source: "portal" })
        .select(APPLICATION_COLUMNS)
        .single();
      if (error) {
        setProblem(
          cycle.is_open
            ? "We could not start your application just now. Please try again in a moment."
            : "Applications are not open yet. Please come back when they open.",
        );
        return;
      }
      const row = data as ApplicationRow;
      appId.current = row.id;
      commit(withEssay(row));
    },
    [cycle, userId, commit],
  );

  /** The track can change while the application is still a draft. */
  const changeTrack = useCallback(async (track: "academic" | "vocational") => {
    const id = appId.current;
    if (!id) return;
    const { error } = await supabase.from("applications").update({ track }).eq("id", id);
    if (error) {
      setProblem("We could not change the track just now. Please try again.");
      return;
    }
    if (latest.current) commit({ ...latest.current, track });
  }, [commit]);

  /** Save right now and wait for it (used before leaving a page). */
  const saveNow = useCallback(async () => {
    if (timer.current) window.clearTimeout(timer.current);
    await flush();
  }, [flush]);

  /**
   * Submit the application with the typed name on the honor pledge. Saves any typing first, and does nothing
   * if that save did not go through. The database decides whether submitting is allowed (the deadline, the
   * status), and its refusal is shown as a friendly message.
   */
  const submit = useCallback(
    async (pledgeName: string): Promise<boolean> => {
      const id = appId.current;
      if (!id) return false;
      if (timer.current) window.clearTimeout(timer.current);
      await flush();
      if (pending.current) {
        setProblem("We could not save your latest changes, so we have not submitted yet. Please check your connection and try again.");
        return false;
      }
      setProblem(null);
      const { data, error } = await supabase
        .from("applications")
        .update({ status: "submitted", pledge_name: pledgeName.trim(), pledge_signed_at: new Date().toISOString() })
        .eq("id", id)
        .select(APPLICATION_COLUMNS)
        .single();
      if (error || !data) {
        setProblem("We could not submit just now. Your answers are safe. Please try again in a moment. If it keeps happening, please contact us.");
        return false;
      }
      commit(withEssay(data as ApplicationRow));
      return true;
    },
    [flush, commit],
  );

  return { loading, cycle, app, problem, saveState, setAnswers, retry, saveNow, start, changeTrack, submit };
}
