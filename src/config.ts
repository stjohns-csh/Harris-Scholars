// Cycle facts for 2027. Dates come from the plan document (November 5, 2026).
// Anything marked "proposed" or "to confirm" is not final.

export const PROGRAM_NAME = "Barbara C. Harris Scholars Program";
export const PROGRAM_LONG_NAME = "Barbara C. Harris Scholars Program for Truth and Reparations";
export const DIOCESE = "Episcopal Diocese of Long Island";

export const DEADLINE_LONG = "Friday, April 16, 2027";
export const DEADLINE_TIME = "11:59 p.m. Eastern";
export const FIX_WINDOW_END = "Friday, April 23, 2027";
export const FINAL_REVIEW = "Saturday, May 22, 2027";

export interface KeyDate {
  date: string;
  event: string;
  status: "Set" | "Proposed" | "To confirm";
}

export const KEY_DATES: KeyDate[] = [
  { date: "Friday, April 16, 2027, 11:59 p.m. Eastern", event: "Applications, essays, letters and transcripts due", status: "Set" },
  { date: "April 19 to Friday, April 23, 2027", event: "Fix window: if the chair finds a problem, you have five business days to correct it", status: "Set" },
  { date: "April 26 to May 7, 2027", event: "Committee reads and scores applications (round one)", status: "Proposed" },
  { date: "May 10 to May 17, 2027", event: "Second reading of top applications (round two)", status: "Proposed" },
  { date: "Saturday, May 22, 2027", event: "Final committee meeting", status: "Set" },
  { date: "To confirm", event: "Headshot and short biography due from recipients (last year: June 10)", status: "To confirm" },
  { date: "To confirm", event: "Awards ceremony (last year: Juneteenth weekend, June 20)", status: "To confirm" },
];

// Program contact address. TEMPORARY: the committee's own address (HarrisScholars@dioceseli.org)
// is not available to us yet, so correspondence comes to Gideon. This is the only place to change it.
// It can also be set per environment with VITE_CONTACT_EMAIL in .env.
export const CONTACT_EMAIL: string =
  (import.meta.env.VITE_CONTACT_EMAIL as string | undefined) || "gideon@stjcsh.org";
export const CONTACT_EMAIL_IS_TEMPORARY = CONTACT_EMAIL !== "HarrisScholars@dioceseli.org";

// The red reminder bar appears this many days before the deadline (only while something is still outstanding). Agreed Nov 8, 2026: 10 days.
export const ALERT_DAYS = 10;

// Reviewers see applicants' names unless this is true (open committee decision: blind review).
// When true, the reviewer screens show "Applicant #0007" in place of the name.
export const BLIND_REVIEW = false;
