import { useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { DraftNote } from "../components/DraftNote";
import { StatusIcon } from "../components/StatusIcon";

/**
 * Sign-in screen. SKETCH ONLY: no email is sent and nobody is signed in.
 * Real emailed-link sign-in is wired up once the diocese's accounts exist.
 */
export function SignIn() {
  const [sent, setSent] = useState(false);
  const [email, setEmail] = useState("");

  function onSubmit(e: FormEvent) {
    e.preventDefault();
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
            <input id="email" className="input" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <span className="hint">Use an address you check often. We will only use it for your application.</span>
          </div>
          <Button type="submit" large block>
            Send me a sign-in link
          </Button>
        </form>
      ) : (
        <div className="card stack" role="status">
          <div className="row">
            <StatusIcon tone="done" size={24} />
            <h2 style={{ margin: 0 }}>Check your email</h2>
          </div>
          <p>
            We will send a link to <strong>{email || "your address"}</strong>. Open it on this device to continue. If it does not arrive in a few minutes, look in your spam folder, or try again.
          </p>
          <p>
            <DraftNote>Sketch only: no email is sent yet</DraftNote>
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
