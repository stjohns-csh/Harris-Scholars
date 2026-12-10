import type { Answers } from "../application/schema";

/** One line of the scoring rubric, as stored in the rubric_rows table. */
export interface RubricRow {
  id: string;
  key: string;
  label: string;
  hint: string | null;
  options: string[];
  points: Record<string, number> | null;
  max_points: number;
  sort: number;
  is_draft: boolean;
}

/** The four eligibility checks on the rubric. They are recorded with the score but do not add points yet (an open committee decision). */
export const QUALIFIERS: { key: string; label: string }[] = [
  { key: "descent", label: "Descendant of enslaved Africans" },
  { key: "heritage", label: "African American or Caribbean American" },
  { key: "citizen", label: "U.S. citizen or permanent resident" },
  { key: "diploma", label: "GED or high school diploma" },
];

/** Round one: each reviewer returns this many names, then picks this many to bring to the meeting. */
export const LIST_SIZE = 9;
export const BRING_SIZE = 6;

export function pointsFor(row: RubricRow, value: string | undefined): number {
  if (!value) return 0;
  if (row.points) return row.points[value] ?? 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function totalOf(rows: RubricRow[], values: Record<string, string>): number {
  return rows.reduce((sum, r) => sum + pointsFor(r, values[r.key]), 0);
}

export function maxOf(rows: RubricRow[]): number {
  return rows.reduce((sum, r) => sum + r.max_points, 0);
}

export function allAnswered(rows: RubricRow[], values: Record<string, string>): boolean {
  return rows.every((r) => values[r.key] !== undefined && values[r.key] !== "");
}

function str(v: string | string[] | undefined): string {
  return typeof v === "string" ? v.trim() : "";
}
function count(v: string | string[] | undefined): number {
  return Array.isArray(v) ? v.filter((x) => x.trim() !== "").length : 0;
}
function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** A plain-words reminder of what the application says for a row. It never picks a score; the reviewer does. */
export function suggestions(a: Answers): Record<string, string> {
  const out: Record<string, string> = {};
  const gpa = str(a.ccGpa) || str(a.hsGpa);
  if (gpa) out.gpa = `The application gives an average of ${gpa}.`;
  out.school = `The application lists ${plural(count(a.schoolVolunteer), "school activity", "school activities")}.`;
  out.community = `The application lists ${plural(count(a.faithService) + count(a.communityHobbies), "community or faith activity", "community or faith activities")}.`;
  out.achievements = `The application lists ${plural(count(a.hsHonors) + count(a.ccHonors), "honor or award", "honors and awards")}.`;
  const jobs = ["e1Name", "e2Name", "e3Name"].filter((k) => str(a[k]) !== "").length;
  out.work = jobs > 0 ? `The application lists ${plural(jobs, "job", "jobs")}.` : "The application lists no jobs.";
  return out;
}
