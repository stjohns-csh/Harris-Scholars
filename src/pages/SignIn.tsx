import { useState, type FormEvent } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { Button } from "../components/Button";
import { DraftNote } from "../components/DraftNote";
import { StatusIcon } from "../components/StatusIcon";
import { supabase, supabaseReady } from "../lib/supabase";

/** Emailed-link sign-in. No password. The same page serves applicants, reviewers and the chair. */
export function SignIn() {
  const { session } = useAuth();
  const [sent, setSent] = useState(false);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (session) return <Navigate to="/apply" replace />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const address = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(address)) {
      setProblem("Please check your email address. It should look like name@example.com.");
      return;
    }
    if (!supabaseReady) {
      setProblem("Sign-in is not set up on this computer yet.");
      return;
    }
    setBusy(true);
    setProblem(null);
    const { error } = await supabase.auth.signInWithOtp({
      email: address,
      options: { emailRedirectTo: `${window.location.origin}/apply`, shouldCreateUser: true },
    });
    setBusy(false);
    if (error) {
      setProblem("We could not send the link just now. Please wait a minute and try again.");
      return;
    }
    setSent(true);
  }

  return (
    <div className="stack" style={{ maxWidth: 520 }}>
      <h1>Sign in or start your application</h1>
      <p className="lede">Enter your email address and we will send you a link. There is no password.</p>

      {!sent ? (
        <form className="card stack" onSubmit={onSubmit} noValidate>
          <div className="field">
            <label htmlFor="email">Your email address</label>
            <input
              id="email"
              className="input"
              type="email"
              autoComplete="email"
              inputMode="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-describedby={problem ? "email-problem" : "email-hint"}
            />
            <span id="email-hint" className="hint">
              Use an address you check often. We will only use it for your application.
            </span>
          </div>
          {problem && (
            <p id="email-problem" role="alert" style={{ color: "var(--color-danger, #B42318)" }}>
              {problem}
            </p>
          )}
          <Button type="submit" large block disabled={busy}>
            {busy ? "Sending…" : "Send me a sign-in link"}
          </Button>
        </form>
      ) : (
        <div className="card stack" role="status">
          <div className="row">
            <StatusIcon tone="done" size={24} />
            <h2 style={{ margin: 0 }}>Check your email</h2>
          </div>
          <p>
            We sent a link to <strong>{email.trim()}</strong>. Open it on this device to continue. If it does not arrive in a few minutes, look in your spam folder, or try again.
          </p>
          <p>
            <DraftNote>Testing mode: emails come from the free Supabase service and are limited in number</DraftNote>
          </p>
          <Button variant="secondary" onClick={() => setSent(false)}>
            Use a different address
          </Button>
        </div>
      )}

      <p className="muted small">
        School counselors and recommenders do not sign in. Please use the personal link we emailed you. Reviewers and committee members use this same page.
      </p>
    </div>
  );
}
