import { useAuth } from "../auth/AuthProvider";
import { DeadlineBanner } from "../components/DeadlineBanner";
import { SignedInHeader } from "../components/Layout";

/** Blank start page after sign-in. The application itself is built in step 3. */
export function StudentDashboard() {
  const { profile } = useAuth();
  const roleLabel = profile?.role === "student" ? "Applicant" : (profile?.role ?? "Signed in");
  return (
    <>
      <SignedInHeader role={roleLabel} />
      <main id="main" tabIndex={-1}>
        <div className="container page" style={{ maxWidth: 640 }}>
          <div className="stack">
            <h1>Welcome</h1>
            <p className="lede">You are signed in as {profile?.email}.</p>
            <DeadlineBanner />
            <div className="card stack">
              <h2 style={{ margin: 0 }}>Your application</h2>
              <p>You have not started yet. The application form is coming soon.</p>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
