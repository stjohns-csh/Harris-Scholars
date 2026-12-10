// The student application, described as data. Pages draw themselves from this, so adding or changing
// a question means editing this file only. Answers are saved as one flat object in applications.answers.
// Keys never change once real applications exist (reviewers' screens will read them).

export type Answers = Record<string, string | string[]>;

export interface Condition {
  key: string;
  equals: string;
}

interface FieldBase {
  key: string;
  label: string;
  hint?: string;
  required?: boolean;
  showIf?: Condition;
  /** Wording the committee has not approved yet; shows a draft marker. */
  draft?: string;
}

export type Field =
  | (FieldBase & { kind: "text"; inputType?: "text" | "email" | "tel" | "date"; autoComplete?: string })
  | (FieldBase & { kind: "textarea"; rows?: number; maxWords?: number })
  | (FieldBase & { kind: "radio"; options: { value: string; label: string }[] })
  | (FieldBase & { kind: "checks"; options: { value: string; label: string }[] })
  | (FieldBase & { kind: "list"; max: number; itemLabel: string });

export interface Heading {
  kind: "heading";
  text: string;
  note?: string;
  showIf?: Condition;
}

export type Item = Field | Heading;

export interface Part {
  n: number;
  slug: string;
  title: string;
  blurb?: string;
  optional?: boolean;
  /** False until the page for this part is built. */
  built: boolean;
  items: Item[];
}

const YES_NO = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
];

function employer(n: number): Item[] {
  const k = (s: string) => `e${n}${s}`;
  const show = { key: "workHistory", equals: "some" };
  return [
    { kind: "heading", text: `Employer ${n}${n === 1 ? " (most recent first)" : ""}`, showIf: show },
    { kind: "text", key: k("Name"), label: "Employer", showIf: show },
    { kind: "text", key: k("Address"), label: "Employer address", showIf: show },
    { kind: "text", key: k("Title"), label: "Job title", showIf: show },
    { kind: "text", key: k("From"), label: "From (month and year)", showIf: show },
    { kind: "text", key: k("To"), label: "To (month and year, or \"present\")", showIf: show },
    {
      kind: "radio",
      key: k("Hours"),
      label: "Hours",
      showIf: show,
      options: [
        { value: "full_time", label: "Full-time" },
        { value: "part_time", label: "Part-time" },
      ],
    },
    { kind: "text", key: k("WeeklyHours"), label: "About how many hours a week?", showIf: { key: k("Hours"), equals: "part_time" } },
    { kind: "textarea", key: k("Duties"), label: "What you did and what you achieved", rows: 3, showIf: show },
  ];
}

function recommender(n: 1 | 2): Item[] {
  const k = (s: string) => `r${n}${s}`;
  return [
    {
      kind: "heading",
      text: n === 1 ? "First recommender" : "Second recommender",
      note:
        n === 1
          ? "Choose someone who knows your schooling, character and potential, such as a teacher, professor, counselor, employer, community leader or pastor. Please do not choose a family member or relative."
          : "Again, please choose someone who is not a family member or relative.",
    },
    { kind: "text", key: k("Name"), label: "Full name", required: true },
    { kind: "text", key: k("Relationship"), label: "How do they know you?", hint: "For example: my English teacher, or my supervisor at work.", required: true },
    { kind: "text", key: k("Title"), label: "Their position or title" },
    { kind: "text", key: k("Org"), label: "Their school or organization" },
    { kind: "text", key: k("Email"), label: "Their email address", required: true, inputType: "email" },
    { kind: "text", key: k("Phone"), label: "Their phone number", inputType: "tel" },
  ];
}

export const ESSAY_MAX_WORDS = 500;

export function wordCount(text: string): number {
  const t = text.trim();
  return t === "" ? 0 : t.split(/\s+/).length;
}

export const PARTS: Part[] = [
  {
    n: 1,
    slug: "about-you",
    title: "About you",
    built: true,
    items: [
      { kind: "text", key: "lastName", label: "Last name", required: true, autoComplete: "family-name" },
      { kind: "text", key: "firstName", label: "First name", required: true, autoComplete: "given-name" },
      { kind: "text", key: "middleName", label: "Middle name (if any)", autoComplete: "additional-name" },
      { kind: "text", key: "street", label: "Street address", required: true, autoComplete: "street-address" },
      { kind: "text", key: "city", label: "City", required: true, autoComplete: "address-level2" },
      { kind: "text", key: "zip", label: "ZIP code", required: true, autoComplete: "postal-code" },
      { kind: "text", key: "cell", label: "Best cell phone number", required: true, inputType: "tel", autoComplete: "tel" },
      { kind: "text", key: "homePhone", label: "Home phone (if you have one)", inputType: "tel" },
      { kind: "text", key: "contactEmail", label: "Best email address", required: true, inputType: "email", autoComplete: "email" },
      { kind: "text", key: "dob", label: "Date of birth", required: true, inputType: "date", autoComplete: "bday" },
      {
        kind: "text",
        key: "guardianEmail",
        label: "Email address of a parent or guardian",
        hint: "Because you are under 18, we ask for this so we can let them know you applied and copy them on our emails to you.",
        inputType: "email",
        required: true,
        showIf: { key: "_under18", equals: "yes" },
        draft: "Waiting on counsel's wording for minors",
      },
      { kind: "heading", text: "Eligibility" },
      {
        kind: "radio",
        key: "citizenship",
        label: "Citizenship status",
        required: true,
        options: [
          { value: "us_citizen", label: "U.S. citizen" },
          { value: "permanent_resident", label: "Permanent resident" },
          { value: "other", label: "Other" },
        ],
      },
      { kind: "text", key: "citizenshipOther", label: "Please describe", showIf: { key: "citizenship", equals: "other" } },
      {
        kind: "radio",
        key: "descent",
        label: "Are you directly descended from African people who were enslaved in the United States or the Caribbean?",
        required: true,
        options: YES_NO,
        draft: "Eligibility question added for the portal; not on the 2026 form",
      },
      {
        kind: "checks",
        key: "heritage",
        label: "Heritage (check all that apply)",
        required: true,
        options: [
          { value: "black_african_american", label: "Black / African American" },
          { value: "black_caribbean_american", label: "Black / Caribbean American" },
          { value: "other", label: "Other" },
        ],
      },
      { kind: "text", key: "heritageOther", label: "Please describe", showIf: { key: "heritage", equals: "other" } },
      { kind: "heading", text: "Faith community", note: "These questions are optional. You may choose not to answer." },
      {
        kind: "radio",
        key: "denomination",
        label: "Religious denomination",
        options: [
          { value: "episcopalian", label: "Episcopalian" },
          { value: "other", label: "Other" },
          { value: "no_answer", label: "Choose not to respond" },
        ],
        draft: "How this counts in review is still to be confirmed by the committee",
      },
      { kind: "text", key: "denominationOther", label: "Please describe", showIf: { key: "denomination", equals: "other" } },
      { kind: "text", key: "parish", label: "Name of your parish or place of worship (if any)" },
      {
        kind: "radio",
        key: "episcopalAttends",
        label: "Do you regularly attend an Episcopal church?",
        options: YES_NO,
        hint: "For the committee's information only. It is not scored.",
      },
      { kind: "text", key: "episcopalParish", label: "Which Episcopal church?", showIf: { key: "episcopalAttends", equals: "yes" } },
      {
        kind: "text",
        key: "episcopalClergy",
        label: "Which clergy person knows you best?",
        hint: "A priest or deacon at that church. Their name is enough.",
        showIf: { key: "episcopalAttends", equals: "yes" },
      },
      {
        kind: "radio",
        key: "gender",
        label: "Gender (optional)",
        options: [
          { value: "male", label: "Male" },
          { value: "female", label: "Female" },
          { value: "non_binary", label: "Non-binary" },
          { value: "no_answer", label: "Choose not to respond" },
        ],
        hint: "Collected for general information only. It does not affect your eligibility.",
        draft: "Committee still deciding whether to keep this question",
      },
    ],
  },
  {
    n: 2,
    slug: "school",
    title: "School and college",
    built: true,
    items: [
      { kind: "heading", text: "High school" },
      { kind: "text", key: "hsName", label: "Current or most recent high school", required: true },
      { kind: "text", key: "hsAddress", label: "School address" },
      { kind: "text", key: "hsGpa", label: "High school GPA", required: true },
      { kind: "text", key: "hsGrad", label: "Graduation date (or expected)", required: true, inputType: "date" },
      { kind: "textarea", key: "hsPrevious", label: "Other high schools you attended (if any)", rows: 2 },
      {
        kind: "radio",
        key: "ged",
        label: "High school equivalency (GED)",
        options: [
          { value: "yes", label: "Yes" },
          { value: "no", label: "No" },
          { value: "in_progress", label: "In progress" },
        ],
      },
      { kind: "text", key: "gedDate", label: "Date issued", inputType: "date", showIf: { key: "ged", equals: "yes" } },
      { kind: "list", key: "hsHonors", label: "Academic honors and awards", hint: "List up to five.", max: 5, itemLabel: "Honor" },

      { kind: "heading", text: "College" },
      {
        kind: "radio",
        key: "collegeStage",
        label: "Which describes you?",
        required: true,
        options: [
          { value: "first_time", label: "I am starting college for the first time" },
          { value: "continuing", label: "I am already in college" },
        ],
      },

      { kind: "heading", text: "Your college plans", showIf: { key: "collegeStage", equals: "first_time" } },
      {
        kind: "radio",
        key: "collegeDecided",
        label: "Have you chosen a college?",
        showIf: { key: "collegeStage", equals: "first_time" },
        options: [
          { value: "decided", label: "Yes, I have decided" },
          { value: "considering", label: "No, I am still deciding" },
        ],
      },
      { kind: "text", key: "ftCollege", label: "College name", showIf: { key: "collegeDecided", equals: "decided" } },
      { kind: "text", key: "ftLocation", label: "Location", showIf: { key: "collegeDecided", equals: "decided" } },
      {
        kind: "radio",
        key: "ftAcceptance",
        label: "Acceptance status",
        showIf: { key: "collegeDecided", equals: "decided" },
        options: [
          { value: "accepted", label: "Accepted" },
          { value: "not_yet", label: "Not yet accepted" },
          { value: "waitlisted", label: "Waitlisted" },
          { value: "other", label: "Other" },
        ],
      },
      { kind: "list", key: "ftChoices", label: "Your top three choices", max: 3, itemLabel: "Choice", showIf: { key: "collegeDecided", equals: "considering" } },
      { kind: "text", key: "ftStart", label: "When do you expect to start?", showIf: { key: "collegeStage", equals: "first_time" } },
      { kind: "text", key: "ftMajor", label: "Intended major or area of study", showIf: { key: "collegeStage", equals: "first_time" } },
      { kind: "textarea", key: "ftGoals", label: "Your educational and professional goals", hint: "A few sentences is fine.", rows: 4, showIf: { key: "collegeStage", equals: "first_time" } },

      { kind: "heading", text: "Your college now", showIf: { key: "collegeStage", equals: "continuing" } },
      { kind: "text", key: "ccCollege", label: "College or university", showIf: { key: "collegeStage", equals: "continuing" } },
      { kind: "text", key: "ccLocation", label: "Location", showIf: { key: "collegeStage", equals: "continuing" } },
      { kind: "text", key: "ccMajor", label: "Current major or area of study", showIf: { key: "collegeStage", equals: "continuing" } },
      {
        kind: "radio",
        key: "ccYear",
        label: "Year in college",
        showIf: { key: "collegeStage", equals: "continuing" },
        options: [
          { value: "freshman", label: "Freshman (1st year)" },
          { value: "sophomore", label: "Sophomore (2nd year)" },
          { value: "junior", label: "Junior (3rd year)" },
          { value: "senior", label: "Senior (4th year)" },
          { value: "other", label: "Other" },
        ],
      },
      { kind: "text", key: "ccGrad", label: "Expected graduation date", inputType: "date", showIf: { key: "collegeStage", equals: "continuing" } },
      { kind: "text", key: "ccGpa", label: "Current GPA", showIf: { key: "collegeStage", equals: "continuing" } },
      { kind: "list", key: "ccHonors", label: "College honors and awards", hint: "List up to five.", max: 5, itemLabel: "Honor", showIf: { key: "collegeStage", equals: "continuing" } },
      { kind: "textarea", key: "ccGoals", label: "Your educational and professional goals", hint: "A few sentences is fine.", rows: 4, showIf: { key: "collegeStage", equals: "continuing" } },
    ],
  },
  {
    n: 3,
    slug: "activities",
    title: "Activities and service",
    built: true,
    items: [
      { kind: "list", key: "faithService", label: "Service at your place of worship", hint: "List up to five. If this does not apply to you, leave it empty.", max: 5, itemLabel: "Activity" },
      { kind: "list", key: "communityHobbies", label: "Community service, hobbies and interests", hint: "List up to five.", max: 5, itemLabel: "Activity" },
      { kind: "list", key: "schoolVolunteer", label: "School and volunteer activities", hint: "School clubs, teams or volunteering, in or outside school. List up to five.", max: 5, itemLabel: "Activity" },
    ],
  },
  {
    n: 4,
    slug: "work",
    title: "Work and military service",
    blurb: "Answer No if none",
    optional: true,
    built: true,
    items: [
      { kind: "heading", text: "Work" },
      {
        kind: "radio",
        key: "workHistory",
        label: "Have you had a job?",
        required: true,
        options: [
          { value: "none", label: "No, I have not had a job" },
          { value: "some", label: "Yes, I will list my jobs" },
        ],
        hint: "You may also send a résumé instead of filling in these boxes. [Draft: how a résumé is attached will come in step 4.]",
      },
      ...employer(1),
      ...employer(2),
      ...employer(3),
      { kind: "heading", text: "Military service" },
      {
        kind: "radio",
        key: "military",
        label: "Have you served in the military?",
        required: true,
        options: [
          { value: "none", label: "No" },
          { value: "served", label: "Yes" },
        ],
      },
      { kind: "text", key: "militaryBranch", label: "Branch of service", showIf: { key: "military", equals: "served" } },
      { kind: "text", key: "militaryFrom", label: "From (month and year)", showIf: { key: "military", equals: "served" } },
      { kind: "text", key: "militaryTo", label: "To (month and year)", showIf: { key: "military", equals: "served" } },
    ],
  },
  {
    n: 5,
    slug: "essay",
    title: "Your essay",
    blurb: "Up to 500 words",
    built: true,
    items: [
      {
        kind: "radio",
        key: "applicantType",
        label: "Have you applied for this scholarship before?",
        required: true,
        options: [
          { value: "new", label: "No, this is my first time" },
          { value: "previous", label: "Yes, I have applied before" },
        ],
      },
      {
        kind: "radio",
        key: "essayPrompt",
        label: "Choose one question to answer",
        required: true,
        showIf: { key: "applicantType", equals: "previous" },
        options: [
          { value: "prompt1", label: "Define \"reparations\" and describe how the Black experience in America has impacted you personally, academically, or professionally." },
          { value: "prompt2", label: "Reflecting on your experiences during the past 12 months, describe how this period has strengthened or changed your academic or career goals." },
        ],
        draft: "Prompts copied from the 2026 form; confirm for 2027",
      },
      {
        kind: "heading",
        text: "Your question",
        note: "How have your education, employment experience, volunteer work, and/or extracurricular activities shaped who you are today and influenced your academic and career goals?",
        showIf: { key: "applicantType", equals: "new" },
      },
      {
        kind: "textarea",
        key: "essay",
        label: "Your essay",
        hint: "Up to 500 words. Write it here or paste it in. It saves as you go.",
        required: true,
        rows: 14,
        maxWords: ESSAY_MAX_WORDS,
        showIf: { key: "applicantType", equals: "new" },
      },
      {
        kind: "textarea",
        key: "essay",
        label: "Your essay",
        hint: "Up to 500 words. Write it here or paste it in. It saves as you go.",
        required: true,
        rows: 14,
        maxWords: ESSAY_MAX_WORDS,
        showIf: { key: "applicantType", equals: "previous" },
      },
    ],
  },
  {
    n: 6,
    slug: "people",
    title: "Who will send your papers",
    blurb: "Counselor and two recommenders",
    built: true,
    items: [
      {
        kind: "heading",
        text: "Who sends your transcript",
        note: "We will email each person on this page a private link to send their part. You will never see the letters; you will see whether each one has arrived. Please let them know to expect our email.",
      },
      {
        kind: "text",
        key: "counselorName",
        label: "Name of the person who will send your transcript",
        hint: "This is usually your school counselor. If you are already in college, it may be the registrar's office or your advisor. We need your most recent transcript from the school you attend now.",
        required: true,
      },
      { kind: "text", key: "counselorTitle", label: "Their position or title" },
      {
        kind: "text",
        key: "counselorEmail",
        label: "Their email address",
        required: true,
        inputType: "email",
        draft: "When these emails are sent is decided in step 4",
      },
      ...recommender(1),
      ...recommender(2),
    ],
  },
  { n: 7, slug: "submit", title: "Review and submit", built: true, items: [] },
];

export function partByNumber(n: number): Part | undefined {
  return PARTS.find((p) => p.n === n);
}

/** Derived answers the form can show or hide things from. */
export function withDerived(answers: Answers): Answers {
  const out: Answers = { ...answers };
  const dob = typeof answers.dob === "string" ? answers.dob : "";
  out._under18 = isUnder18(dob) ? "yes" : "no";
  return out;
}

export function isUnder18(dob: string, today: Date = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) return false;
  const [y, m, d] = dob.split("-").map(Number);
  const eighteenth = new Date(y + 18, m - 1, d);
  return eighteenth.getTime() > today.getTime();
}

export function isVisible(item: Item, answers: Answers): boolean {
  if (!item.showIf) return true;
  const v = answers[item.showIf.key];
  return Array.isArray(v) ? v.includes(item.showIf.equals) : v === item.showIf.equals;
}

function hasValue(v: string | string[] | undefined): boolean {
  if (Array.isArray(v)) return v.some((s) => s.trim() !== "");
  return typeof v === "string" && v.trim() !== "";
}

function overLimit(f: Field, answers: Answers): boolean {
  if (f.kind !== "textarea" || !f.maxWords) return false;
  const v = answers[f.key];
  return typeof v === "string" && wordCount(v) > f.maxWords;
}

export type PartState = "done" | "in_progress" | "not_started";

export function partState(part: Part, raw: Answers): PartState {
  if (!part.built || part.slug === "submit") return "not_started";
  const answers = withDerived(raw);
  const fields = part.items.filter((i): i is Field => i.kind !== "heading" && isVisible(i, answers));
  const anyAnswer = fields.some((f) => hasValue(answers[f.key]));
  const missing = fields.some((f) => (f.required && !hasValue(answers[f.key])) || overLimit(f, answers));
  if (!anyAnswer) return "not_started";
  return missing ? "in_progress" : "done";
}

/** Names the first required question still empty, for a friendly nudge. */
export function firstMissing(part: Part, raw: Answers): string | null {
  const answers = withDerived(raw);
  for (const i of part.items) {
    if (i.kind === "heading" || !isVisible(i, answers)) continue;
    if (i.required && !hasValue(answers[i.key])) return i.label;
    if (overLimit(i, answers)) return `${i.label} (over ${ESSAY_MAX_WORDS} words)`;
  }
  return null;
}

/** The last part is not a form. It is done once submitted, and ready when every part before it is done. */
export function reviewState(earlier: PartState[], status: string): PartState {
  if (status !== "draft" && status !== "needs_fix") return "done";
  return earlier.every((x) => x === "done") ? "in_progress" : "not_started";
}

export interface Problem {
  part: number;
  message: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function text(v: string | string[] | undefined): string {
  return typeof v === "string" ? v.trim() : "";
}

/**
 * Everything that must be put right before the application can be submitted, with the part it belongs to.
 * The same rules the checklist uses, plus email checks. An empty list means the application may be submitted.
 */
export function submitProblems(raw: Answers): Problem[] {
  const answers = withDerived(raw);
  const out: Problem[] = [];
  for (const part of PARTS) {
    if (!part.built) continue;
    let section = "";
    for (const item of part.items) {
      if (!isVisible(item, answers)) continue;
      if (item.kind === "heading") {
        section = item.text;
        continue;
      }
      const name = part.n === 6 && section ? `${section}: ${item.label}` : item.label;
      const v = answers[item.key];
      if (item.required && !hasValue(v)) {
        out.push({ part: part.n, message: `${name} has not been answered yet.` });
      } else if (overLimit(item, answers)) {
        out.push({ part: part.n, message: `${name} is over the ${item.kind === "textarea" ? item.maxWords : ""}-word limit.` });
      } else if (item.kind === "text" && item.inputType === "email" && text(v) !== "" && !EMAIL_RE.test(text(v))) {
        out.push({ part: part.n, message: `${name} does not look like an email address.` });
      }
    }
  }
  const mine = text(answers.contactEmail).toLowerCase();
  const first = text(answers.r1Email).toLowerCase();
  const second = text(answers.r2Email).toLowerCase();
  if (first !== "" && first === second) {
    out.push({ part: 6, message: "Your two recommenders need different email addresses." });
  }
  if (mine !== "" && (first === mine || second === mine)) {
    out.push({ part: 6, message: "A recommender's email address is the same as yours. Please use their own address." });
  }
  return out;
}
