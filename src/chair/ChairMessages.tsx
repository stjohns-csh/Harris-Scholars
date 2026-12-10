import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { Button } from "../components/Button";
import { supabase } from "../lib/supabase";
import { ChairShell } from "./RequireChair";
import { applicantName, useChairApplications } from "./useChair";

type Audience = "applicant" | "applicants" | "incomplete_applicants" | "reviewers";

const CHOICES: { value: Audience; label: string; hint: string }[] = [
  { value: "applicants", label: "All applicants", hint: "Everyone who has started an application. Parents of applicants under 18 are copied." },
  { value: "incomplete_applicants", label: "Applicants who have not submitted yet", hint: "A gentle reminder to finish. Parents of applicants under 18 are copied." },
  { value: "applicant", label: "One applicant", hint: "Choose the person below. A parent is copied if they are under 18." },
  { value: "reviewers", label: "All reviewers", hint: "Everyone on the review committee." },
];

interface SendResult {
  ok: boolean;
  sent?: number;
  guardians_copied?: number;
  not_sent_test_mode?: number;
  failed?: number;
  message?: string;
}

/** The chair writes one message and sends it to applicants, one applicant, or the reviewers. */
export function ChairMessages() {
  const [params] = useSearchParams();
  const preset = params.get("application") ?? "";
  const { apps } = useChairApplications();
  const [audience, setAudience] = useState<Audience>(preset ? "applicant" : "applicants");
  const [applicationId, setApplicationId] = useState(preset);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<SendResult | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (preset) {
      setAudience("applicant");
      setApplicationId(preset);
    }
  }, [preset]);

  const choice = CHOICES.find((c) => c.value === audience)!;
  const ready = subject.trim() !== "" && message.trim() !== "" && (audience !== "applicant" || applicationId !== "");

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!ready || sending) return;
    const target = audience === "applicant" ? applicantName(apps.find((a) => a.id === applicationId) ?? { answers: {}, applicant_number: 0 }) : choice.label.toLowerCase();
    if (!window.confirm(`Send this message to ${target}? The chair is copied, and it cannot be unsent.`)) return;
    setSending(true);
    setProblem(null);
    setResult(null);
    const { data, error } = await supabase.functions.invoke("send-message", {
      body: { audience, subject: subject.trim(), message: message.trim(), applicationId: audience === "applicant" ? applicationId : undefined },
    });
    setSending(false);
    if (error || !data) {
      setProblem("The message could not be sent. Nothing was sent. Please try again in a moment.");
      return;
    }
    const r = data as SendResult;
    if (!r.ok) {
      setProblem(r.message ?? "The message could not be sent. Nothing was sent.");
      return;
    }
    setResult(r);
    setSubject("");
    setMessage("");
  }

  return (
    <ChairShell>
      <h1>Send a message</h1>
      <p>Each person gets their own email, and you are copied on all of them.</p>
      <form className="card stack" onSubmit={onSubmit}>
        <fieldset className="field">
          <legend>Who should receive it?</legend>
          {CHOICES.map((c) => (
            <label key={c.value} className="choice-row">
              <input type="radio" name="audience" value={c.value} checked={audience === c.value} onChange={() => setAudience(c.value)} />
              <span>{c.label}</span>
            </label>
          ))}
          <span className="hint">{choice.hint}</span>
        </fieldset>

        {audience === "applicant" && (
          <div className="field">
            <label htmlFor="who">Applicant</label>
            <select id="who" className="input" value={applicationId} onChange={(e) => setApplicationId(e.target.value)}>
              <option value="">Choose an applicant</option>
              {apps.map((a) => (
                <option key={a.id} value={a.id}>
                  {applicantName(a)}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="field">
          <label htmlFor="subject">Subject</label>
          <input id="subject" className="input" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={150} />
        </div>
        <div className="field">
          <label htmlFor="body">Message</label>
          <textarea id="body" className="input textarea" rows={10} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={8000} />
          <span className="hint">Plain text. Blank lines start a new paragraph.</span>
        </div>

        {problem && (
          <p role="alert" style={{ color: "var(--alert-fg)" }}>
            {problem}
          </p>
        )}
        {result && (
          <p role="status">
            Sent to {result.sent ?? 0} {result.sent === 1 ? "person" : "people"}.
            {(result.guardians_copied ?? 0) > 0 && ` ${result.guardians_copied} parent or guardian ${result.guardians_copied === 1 ? "was" : "were"} copied.`}
            {(result.not_sent_test_mode ?? 0) > 0 && ` ${result.not_sent_test_mode} not sent because the portal is still in test mode.`}
            {(result.failed ?? 0) > 0 && ` ${result.failed} could not be sent.`}
          </p>
        )}
        <div className="row">
          <Button type="submit" large disabled={!ready || sending}>
            {sending ? "Sending…" : "Send message"}
          </Button>
        </div>
      </form>
    </ChairShell>
  );
}
