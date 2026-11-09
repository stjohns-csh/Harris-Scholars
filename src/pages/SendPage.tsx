import { useCallback, useEffect, useId, useLayoutEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { StatusBadge } from "../components/StatusBadge";
import { CONTACT_EMAIL, DIOCESE, PROGRAM_NAME } from "../config";
import { supabase, supabaseReady } from "../lib/supabase";

// The counselor and recommender page, reached from the private link in their email. No account, no sign-in.
// It never explains why a link failed (so nobody can probe it) and never shows anything except the student's name.

interface Item {
  request_id: string;
  student: string;
  kind: "transcript" | "letter";
  slot: number;
  state: "waiting" | "uploaded" | "problem";
}
interface Home {
  items: Item[];
  deadline_at: string | null;
  expires_at: string;
}

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = ["application/pdf", "image/jpeg", "image/png"];

function longDate(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-US", {
    timeZone: "America/New_York",
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function ItemCard({ item, token, onChanged }: { item: Item; token: string; onChanged: (message: string) => void }) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const what = item.kind === "letter" ? "recommendation letter" : "transcript";
  const received = item.state === "uploaded";

  async function onPick(file: File | undefined) {
    if (!file) return;
    setError("");
    if (!ALLOWED_TYPES.includes(file.type)) {
      setError("We can accept a PDF, JPG or PNG file. Please choose one of those.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("That file is larger than 10 MB. Please upload a smaller file.");
      return;
    }
    setBusy(true);
    const form = new FormData();
    form.append("token", token);
    form.append("request_id", item.request_id);
    form.append("file", file);
    try {
      const { data, error: fnError } = await supabase.functions.invoke("uploader-upload", { body: form });
      if (fnError || !data || data.ok !== true) {
        setError((data && data.problem) || `Something went wrong. Please try again, or write to ${CONTACT_EMAIL}.`);
      } else {
        onChanged(data.receipt === "sent" ? "Thank you. We received it, and a receipt is on its way to your email." : "Thank you. We received it.");
      }
    } catch {
      setError(`Something went wrong. Please try again, or write to ${CONTACT_EMAIL}.`);
    }
    setBusy(false);
  }

  const picker = (
    <>
      <label htmlFor={id} className={received ? "btn btn-secondary" : "btn btn-primary btn-block"} style={{ cursor: "pointer" }}>
        {busy ? "Uploading…" : received ? "Upload a different file" : "Choose a file"}
      </label>
      <input
        id={id}
        className="visually-hidden"
        type="file"
        accept="application/pdf,image/jpeg,image/png"
        disabled={busy}
        onChange={(e) => {
          void onPick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </>
  );

  return (
    <div className="card stack-tight">
      <div className="send-head">
        <div>
          <strong className="send-name">{item.student}</strong>
          <div className="muted">Asked you for: {what}</div>
        </div>
        {received ? (
          <StatusBadge tone="done">Received</StatusBadge>
        ) : item.state === "problem" ? (
          <StatusBadge tone="alert">Please upload again</StatusBadge>
        ) : (
          <StatusBadge tone="waiting">Waiting on you</StatusBadge>
        )}
      </div>
      {!received && (
        <div className="upload-box">
          <span>
            {item.kind === "transcript"
              ? "Upload the student's most recent transcript from the school they attend now."
              : "Upload your recommendation letter for this student."}
          </span>
          {picker}
          <span className="hint">PDF, JPG or PNG, up to 10 MB. A phone photo works.</span>
        </div>
      )}
      {received && <div>{picker}</div>}
      <div aria-live="polite" role="status" className="small">
        {error && <span style={{ color: "var(--alert, #B42318)" }}>{error}</span>}
      </div>
    </div>
  );
}

export function SendPage() {
  const { token = "" } = useParams();
  const [state, setState] = useState<"loading" | "bad" | "ok">("loading");
  const [home, setHome] = useState<Home | null>(null);
  const [notice, setNotice] = useState("");

  useLayoutEffect(() => {
    document.body.dataset.theme = "diocese";
    return () => {
      delete document.body.dataset.theme;
    };
  }, []);

  const load = useCallback(async () => {
    if (!supabaseReady) {
      setState("bad");
      return;
    }
    try {
      const { data, error } = await supabase.functions.invoke("uploader-home", { body: { token } });
      if (error || !data || data.ok !== true) {
        setState("bad");
        return;
      }
      setHome({ items: data.items, deadline_at: data.deadline_at, expires_at: data.expires_at });
      setState("ok");
    } catch {
      setState("bad");
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <header className="site-header">
        <div className="container inner">
          <span className="wordmark">
            <span>
              Barbara C. Harris Scholars
              <span className="role-label">Counselor and recommender page</span>
            </span>
          </span>
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        <div className="container page">
          <div className="stack">
            {state === "loading" && <p>One moment…</p>}
            {state === "bad" && (
              <>
                <h1>We could not open this page</h1>
                <p className="lede">
                  Please use the link in the email we sent you. If it still does not work, write to{" "}
                  <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> and we will help.
                </p>
              </>
            )}
            {state === "ok" && home && (
              <>
                <h1>Thank you for helping</h1>
                <p className="lede">
                  {home.items.length === 1 ? "This student asked" : "These students asked"} you for a transcript or a letter. You do not need an
                  account. Please keep this page's link to yourself.
                </p>
                <div className="banner">
                  <strong>Please upload by {longDate(home.deadline_at)}.</strong> This link stops working after {longDate(home.expires_at)}.
                </div>
                {notice && (
                  <div className="banner" role="status">
                    {notice}
                  </div>
                )}
                {home.items.map((item) => (
                  <ItemCard
                    key={item.request_id}
                    item={item}
                    token={token}
                    onChanged={(m) => {
                      setNotice(m);
                      void load();
                    }}
                  />
                ))}
                <div className="card">
                  <strong>About privacy</strong>
                  <p className="muted" style={{ marginBottom: 0 }}>
                    Letters are seen only by the scholarship committee. The student can see that a letter arrived, but not what it says.
                  </p>
                </div>
                <p className="muted small">
                  Need help? Write to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
                </p>
              </>
            )}
          </div>
        </div>
      </main>
      <footer className="site-footer">
        <div className="container">
          {PROGRAM_NAME}, {DIOCESE}.
        </div>
      </footer>
    </>
  );
}
