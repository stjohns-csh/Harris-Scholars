import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import type { Answers } from "../application/schema";

export interface ChairApp {
  id: string;
  applicant_number: number;
  cycle_id: string;
  track: "academic" | "vocational";
  status: string;
  answers: Answers;
  essay: string | null;
  guardian_email: string | null;
  submitted_at: string | null;
  problem_message: string | null;
}

const COLUMNS = "id, applicant_number, cycle_id, track, status, answers, essay, guardian_email, submitted_at, problem_message";
const BUCKET = "application-files";

function str(v: string | string[] | undefined): string {
  return typeof v === "string" ? v.trim() : "";
}

/** "Jordan Sample", or "Applicant 7" if no name has been entered yet. */
export function applicantName(a: Pick<ChairApp, "answers" | "applicant_number">): string {
  const name = `${str(a.answers.firstName)} ${str(a.answers.lastName)}`.trim();
  return name !== "" ? name : `Applicant ${a.applicant_number}`;
}

export const STATUS_LABEL: Record<string, { label: string; tone: "done" | "progress" | "waiting" | "alert" }> = {
  draft: { label: "Still a draft", tone: "waiting" },
  submitted: { label: "Submitted", tone: "progress" },
  needs_fix: { label: "Needs a fix", tone: "alert" },
  ready_for_review: { label: "Ready for review", tone: "done" },
  not_eligible: { label: "Not eligible", tone: "alert" },
  withdrawn: { label: "Withdrawn", tone: "waiting" },
};

export interface Papers {
  received: number;
  total: number;
}

/** Every application for the current cycle, with how many of the requested papers have arrived. */
export function useChairApplications() {
  const [apps, setApps] = useState<ChairApp[]>([]);
  const [papers, setPapers] = useState<Record<string, Papers>>({});
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const [a, r] = await Promise.all([
        supabase.from("applications").select(COLUMNS).order("applicant_number", { ascending: true }),
        supabase.from("upload_requests").select("application_id, state"),
      ]);
      if (!active) return;
      if (a.error) {
        setProblem("We could not load the applications. Please try again in a moment.");
        setLoading(false);
        return;
      }
      const tally: Record<string, Papers> = {};
      for (const row of (r.data ?? []) as { application_id: string; state: string }[]) {
        const t = tally[row.application_id] ?? { received: 0, total: 0 };
        t.total += 1;
        if (row.state === "uploaded") t.received += 1;
        tally[row.application_id] = t;
      }
      setApps((a.data ?? []) as ChairApp[]);
      setPapers(tally);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  return { apps, papers, loading, problem };
}

export interface ChairRequest {
  id: string;
  kind: "transcript" | "letter";
  slot: number;
  state: "waiting" | "uploaded" | "problem";
  entered_name: string | null;
  entered_email: string | null;
  last_sent_at: string | null;
  uploaded_at: string | null;
}

export interface ChairFile {
  id: string;
  kind: string;
  storage_path: string;
  original_name: string | null;
  blank_flag: boolean;
  created_at: string;
  /** A private link that works for one hour. */
  url: string | null;
}

export function isPdf(f: Pick<ChairFile, "storage_path" | "original_name">): boolean {
  return f.storage_path.toLowerCase().endsWith(".pdf");
}

/** One application with everything attached to it, and a private one-hour link for each file. */
export function useChairApplication(id: string | undefined) {
  const [app, setApp] = useState<ChairApp | null>(null);
  const [requests, setRequests] = useState<ChairRequest[]>([]);
  const [files, setFiles] = useState<ChairFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let active = true;
    (async () => {
      const [a, r, f] = await Promise.all([
        supabase.from("applications").select(COLUMNS).eq("id", id).maybeSingle(),
        supabase.from("upload_requests").select("id, kind, slot, state, entered_name, entered_email, last_sent_at, uploaded_at").eq("application_id", id),
        supabase.from("files").select("id, kind, storage_path, original_name, blank_flag, created_at").eq("application_id", id).order("created_at", { ascending: true }),
      ]);
      if (!active) return;
      if (a.error || !a.data) {
        setProblem("We could not find that application.");
        setLoading(false);
        return;
      }
      const rawFiles = (f.data ?? []) as Omit<ChairFile, "url">[];
      const withUrls: ChairFile[] = [];
      for (const file of rawFiles) {
        const signed = await supabase.storage.from(BUCKET).createSignedUrl(file.storage_path, 3600);
        withUrls.push({ ...file, url: signed.data?.signedUrl ?? null });
      }
      if (!active) return;
      const order = (x: ChairRequest) => (x.kind === "transcript" ? 0 : x.slot);
      setApp(a.data as ChairApp);
      setRequests([...((r.data ?? []) as ChairRequest[])].sort((x, y) => order(x) - order(y)));
      setFiles(withUrls);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [id]);

  return { app, requests, files, loading, problem };
}
