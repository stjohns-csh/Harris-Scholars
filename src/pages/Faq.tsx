import { DraftNote } from "../components/DraftNote";
import { FIX_WINDOW_END } from "../config";

const QUESTIONS: { q: string; a: string }[] = [
  { q: "Do I need to be Episcopalian?", a: "No. You do not need to belong to the Episcopal Church or any religious group to apply. We do ask which denomination, if any, you belong to, and applicants from Episcopal parishes receive some additional consideration from the committee. You may choose not to answer. [Draft: the committee must confirm exactly how this counts.]" },
  { q: "Can I save my application and finish later?", a: "Yes. Everything saves as you go, and you can come back with a new sign-in link." },
  { q: "Who sends in my transcript?", a: "Normally your school counselor. You name your counselor in the application and they receive a personal link to upload it. You send nothing by mail." },
  { q: "Who can write my letters of recommendation?", a: "Teachers, counselors, professors, employers, community leaders and clergy. Family members and relatives cannot. Letters stay private; you can see only whether each one has arrived." },
  { q: "What if something is missing or unreadable?", a: `The committee chair checks every application as it comes in. If something needs fixing, you will see "Action needed" on your page, and you have until ${FIX_WINDOW_END} to correct it.` },
  { q: "Do I need a Google account?", a: "No. You apply here with only an email address. We send you a sign-in link, so there is no password and no other account to set up." },
  { q: "How is the money paid?", a: "The scholarship is paid to your college or training program, not to you. You will be asked to show that you are enrolled or registered before the funds are released." },
  { q: "Can I apply on paper?", a: "A printable form will be available for people who need it. This answer will be completed once the mailing details are settled." },
];

export function Faq() {
  return (
    <div className="stack">
      <h1>Questions and answers</h1>
      <p>
        <DraftNote>Adapted from dioceseli.org and the 2026 application; needs approval</DraftNote>
      </p>
      {QUESTIONS.map((item) => (
        <details key={item.q} className="card">
          <summary style={{ cursor: "pointer", fontWeight: 600, minHeight: 44, display: "flex", alignItems: "center" }}>{item.q}</summary>
          <p style={{ marginTop: 12, marginBottom: 0 }}>{item.a}</p>
        </details>
      ))}
    </div>
  );
}
