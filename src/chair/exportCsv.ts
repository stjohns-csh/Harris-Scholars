import { PARTS, isVisible, withDerived, type Answers } from "../application/schema";
import { supabase } from "../lib/supabase";
import { answerText } from "./AnswerList";
import { applicantName } from "./useChair";

function cell(v: unknown): string {
  let s = v === null || v === undefined ? "" : String(v);
  // A spreadsheet treats a cell starting with = + - @ as a formula. Keep applicants' words from running as one.
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s;
  if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
}

/** Comma-separated text that Excel and Google Sheets open correctly, accents included. */
export function toCsv(rows: unknown[][]): string {
  return "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
}

export function downloadText(fileName: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

interface AppRow {
  id: string;
  applicant_number: number;
  track: string;
  status: string;
  answers: Answers;
  essay: string | null;
  guardian_email: string | null;
  pledge_name: string | null;
  submitted_at: string | null;
  decisions: { decision: string } | { decision: string }[] | null;
  scores: { total: number | null; submitted_at: string | null }[] | null;
}

async function loadApps(cycleId: string): Promise<AppRow[]> {
  const { data, error } = await supabase
    .from("applications")
    .select("id, applicant_number, track, status, answers, essay, guardian_email, pledge_name, submitted_at, decisions(decision), scores(total, submitted_at)")
    .eq("cycle_id", cycleId)
    .order("applicant_number", { ascending: true });
  if (error) throw new Error("applications");
  return (data ?? []) as AppRow[];
}

/** One row per applicant: everything they answered, their essay, the committee's decision and average score. */
export async function applicantsCsv(cycleId: string): Promise<string> {
  const apps = await loadApps(cycleId);
  const { data: reqs } = await supabase.from("upload_requests").select("application_id, kind, state").in("application_id", apps.map((a) => a.id));
  const papers = new Map<string, { t: string; l: string }>();
  for (const a of apps) {
    const mine = ((reqs ?? []) as { application_id: string; kind: string; state: string }[]).filter((r) => r.application_id === a.id);
    const letters = mine.filter((r) => r.kind === "letter");
    papers.set(a.id, {
      t: mine.some((r) => r.kind === "transcript" && r.state === "uploaded") ? "received" : "not received",
      l: `${letters.filter((r) => r.state === "uploaded").length} of ${letters.length} received`,
    });
  }

  const columns: { header: string; key: string; part: number }[] = [];
  const fields: Record<string, unknown>[] = [];
  for (const part of PARTS) {
    if (!part.built || part.slug === "submit") continue;
    for (const item of part.items) {
      if (item.kind === "heading" || item.key === "essay") continue;
      columns.push({ header: `${part.n}. ${item.label}`, key: item.key, part: part.n });
      fields.push(item as unknown as Record<string, unknown>);
    }
  }

  const head = ["Applicant number", "Name", "Track", "Status", "Submitted", "Parent or guardian email", ...columns.map((c) => c.header), "Essay", "Pledge name", "Transcript", "Letters", "Decision", "Average score (submitted)", "Scores submitted"];
  const rows: unknown[][] = [head];
  for (const a of apps) {
    const derived = withDerived(a.answers ?? {});
    const answers = columns.map((c, i) => {
      const f = fields[i] as unknown as Parameters<typeof answerText>[0];
      for (const part of PARTS) for (const item of part.items) if (item.kind !== "heading" && item.key === c.key && !isVisible(item, derived)) return "";
      return answerText(f, derived[c.key]);
    });
    const submitted = (a.scores ?? []).filter((s) => s.submitted_at && s.total !== null);
    const avg = submitted.length ? (submitted.reduce((sum, s) => sum + Number(s.total), 0) / submitted.length).toFixed(2) : "";
    const decision = Array.isArray(a.decisions) ? a.decisions[0]?.decision : a.decisions?.decision;
    const p = papers.get(a.id);
    rows.push([
      String(a.applicant_number).padStart(4, "0"),
      applicantName(a),
      a.track,
      a.status,
      a.submitted_at ?? "",
      a.guardian_email ?? "",
      ...answers,
      a.essay ?? "",
      a.pledge_name ?? "",
      p?.t ?? "",
      p?.l ?? "",
      decision ?? "",
      avg,
      submitted.length,
    ]);
  }
  return toCsv(rows);
}

/** One row per reviewer's score, with each rubric answer in its own column. */
export async function scoresCsv(cycleId: string): Promise<string> {
  const apps = await loadApps(cycleId);
  const numbers = new Map(apps.map((a) => [a.id, a]));
  const { data, error } = await supabase
    .from("scores")
    .select("application_id, reviewer_id, round, values, qualifiers, comment, total, submitted_at")
    .in("application_id", apps.map((a) => a.id));
  if (error) throw new Error("scores");
  const scores = (data ?? []) as { application_id: string; reviewer_id: string; round: number; values: Record<string, unknown>; qualifiers: Record<string, unknown>; comment: string | null; total: number | null; submitted_at: string | null }[];
  const { data: people } = await supabase.from("profiles").select("id, full_name").in("id", Array.from(new Set(scores.map((s) => s.reviewer_id))));
  const names = new Map(((people ?? []) as { id: string; full_name: string | null }[]).map((p) => [p.id, p.full_name ?? ""]));
  const valueKeys = Array.from(new Set(scores.flatMap((s) => Object.keys(s.values ?? {})))).sort();
  const qualKeys = Array.from(new Set(scores.flatMap((s) => Object.keys(s.qualifiers ?? {})))).sort();
  const rows: unknown[][] = [["Applicant number", "Applicant", "Track", "Reviewer", "Round", ...valueKeys, ...qualKeys.map((k) => `Qualifier: ${k}`), "Total", "Comment", "Submitted"]];
  for (const s of scores.sort((a, b) => (numbers.get(a.application_id)?.applicant_number ?? 0) - (numbers.get(b.application_id)?.applicant_number ?? 0) || a.round - b.round)) {
    const a = numbers.get(s.application_id);
    rows.push([
      a ? String(a.applicant_number).padStart(4, "0") : "",
      a ? applicantName(a) : "",
      a?.track ?? "",
      names.get(s.reviewer_id) ?? "",
      s.round,
      ...valueKeys.map((k) => (s.values?.[k] === undefined ? "" : String(s.values[k]))),
      ...qualKeys.map((k) => (s.qualifiers?.[k] === undefined ? "" : String(s.qualifiers[k]))),
      s.total ?? "",
      s.comment ?? "",
      s.submitted_at ?? "",
    ]);
  }
  return toCsv(rows);
}

/** Everything about one applicant in one spreadsheet: answers, essay, papers, files, every reader's scores and comments, and the decision. */
export async function applicantDetailCsv(appId: string): Promise<{ fileName: string; csv: string }> {
  const { data: a, error } = await supabase
    .from("applications")
    .select("id, applicant_number, cycle_id, track, status, answers, essay, guardian_email, pledge_name, submitted_at, problem_message, decisions(decision)")
    .eq("id", appId)
    .maybeSingle();
  if (error || !a) throw new Error("application");
  const app = a as unknown as AppRow & { cycle_id: string; problem_message: string | null };
  const [reqs, files, scoresRes, rubric] = await Promise.all([
    supabase.from("upload_requests").select("kind, slot, state, entered_name, entered_email, last_sent_at, uploaded_at").eq("application_id", appId),
    supabase.from("files").select("kind, original_name, created_at, student_uploaded, uploaded_by_chair, chair_reason, blank_flag").eq("application_id", appId).order("created_at", { ascending: true }),
    supabase.from("scores").select("reviewer_id, round, values, qualifiers, comment, total, submitted_at").eq("application_id", appId).order("round", { ascending: true }),
    supabase.from("rubric_rows").select("key, label, max_points").eq("cycle_id", app.cycle_id).eq("track", app.track).order("sort", { ascending: true }),
  ]);
  if (reqs.error || files.error || scoresRes.error || rubric.error) throw new Error("details");
  const scores = (scoresRes.data ?? []) as { reviewer_id: string; round: number; values: Record<string, unknown>; qualifiers: Record<string, unknown>; comment: string | null; total: number | null; submitted_at: string | null }[];
  const { data: people } = await supabase.from("profiles").select("id, full_name, email").in("id", Array.from(new Set(scores.map((s) => s.reviewer_id))));
  const names = new Map(((people ?? []) as { id: string; full_name: string | null; email: string | null }[]).map((p) => [p.id, p.full_name?.trim() || p.email || "Reader"]));
  const labels = new Map(((rubric.data ?? []) as { key: string; label: string; max_points: number }[]).map((r) => [r.key, r]));
  const name = applicantName(app);
  const rows: unknown[][] = [["Section", "Item", "Value"]];
  const add = (section: string, item: string, value: unknown) => rows.push([section, item, value]);

  add("Applicant", "Applicant number", String(app.applicant_number).padStart(4, "0"));
  add("Applicant", "Name", name);
  add("Applicant", "Track", app.track);
  add("Applicant", "Status", app.status);
  add("Applicant", "Submitted", app.submitted_at ?? "");
  add("Applicant", "Parent or guardian email", app.guardian_email ?? "");
  add("Applicant", "Pledge name", app.pledge_name ?? "");
  if (app.problem_message) add("Applicant", "Chair's note about a problem", app.problem_message);
  const decision = Array.isArray(app.decisions) ? app.decisions[0]?.decision : app.decisions?.decision;
  add("Applicant", "Committee decision", decision ?? "");

  const derived = withDerived(app.answers ?? {});
  for (const part of PARTS) {
    if (!part.built || part.slug === "submit") continue;
    for (const item of part.items) {
      if (item.kind === "heading" || item.key === "essay" || !isVisible(item, derived)) continue;
      add(`Application, part ${part.n}`, item.label, answerText(item as unknown as Parameters<typeof answerText>[0], derived[item.key]));
    }
  }
  add("Essay", "Essay", app.essay ?? "");

  for (const r of (reqs.data ?? []) as { kind: string; slot: number; state: string; entered_name: string | null; entered_email: string | null; last_sent_at: string | null; uploaded_at: string | null }[]) {
    add("Papers from others", `${r.kind === "transcript" ? "Transcript" : `Recommendation letter ${r.slot}`}: ${r.entered_name ?? ""} ${r.entered_email ?? ""}`.trim(), `${r.state}${r.uploaded_at ? `, received ${r.uploaded_at}` : r.last_sent_at ? `, last emailed ${r.last_sent_at}` : ""}`);
  }
  for (const f of (files.data ?? []) as { kind: string; original_name: string | null; created_at: string; student_uploaded: boolean; uploaded_by_chair: boolean; chair_reason: string | null; blank_flag: boolean }[]) {
    add("Files", f.kind, [f.original_name ?? "file", f.created_at, f.student_uploaded ? "uploaded by the student" : "", f.uploaded_by_chair ? `uploaded by the chair${f.chair_reason ? `: ${f.chair_reason}` : ""}` : "", f.blank_flag ? "may be blank" : ""].filter(Boolean).join("; "));
  }

  for (const s of scores) {
    const who = `${s.round === 2 ? "Second" : "First"} round, ${names.get(s.reviewer_id) ?? "Reader"}`;
    for (const [k, v] of Object.entries(s.values ?? {})) add("Scores", `${who}: ${labels.get(k)?.label ?? k}`, v as string);
    for (const [k, v] of Object.entries(s.qualifiers ?? {})) add("Scores", `${who}: eligibility check ${k}`, v ? "Yes" : "No");
    add("Scores", `${who}: total (provisional)`, s.total ?? "");
    add("Scores", `${who}: comment`, s.comment ?? "");
    add("Scores", `${who}: submitted`, s.submitted_at ?? "not submitted");
  }
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "applicant";
  return { fileName: `applicant-${String(app.applicant_number).padStart(4, "0")}-${slug}.csv`, csv: toCsv(rows) };
}
