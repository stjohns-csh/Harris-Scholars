import { useEffect, type ReactNode } from "react";
import { Link, NavLink } from "react-router-dom";
import { RequireAuth } from "../auth/RequireAuth";
import { useAuth } from "../auth/AuthProvider";
import { SignedInHeader } from "../components/Layout";
import { BLIND_REVIEW } from "../config";
import { applicantName, type ChairApp } from "../chair/useChair";
import { useReviewTarget } from "./useReview";

/** Reviewers, the chair and an administrator may score. The database decides which applications each person can open. */
function Gate({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  const ok = profile?.role === "reviewer" || profile?.role === "chair" || profile?.role === "administrator";
  if (!ok) {
    return (
      <>
        <SignedInHeader role="Signed in" />
        <main id="main" tabIndex={-1}>
          <div className="container page stack">
            <h1>This page is for committee reviewers</h1>
            <p>Please sign in with the email address the committee has on file for you.</p>
          </div>
        </main>
      </>
    );
  }
  return <>{children}</>;
}

export function RequireReviewer({ children }: { children: ReactNode }) {
  return (
    <RequireAuth>
      <Gate>{children}</Gate>
    </RequireAuth>
  );
}

/** The name a reviewer sees, or the applicant number when review is blind. */
export function reviewName(a: Pick<ChairApp, "answers" | "applicant_number">): string {
  return BLIND_REVIEW ? `Applicant #${String(a.applicant_number).padStart(4, "0")}` : applicantName(a);
}

export function ReviewShell({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  const { round, rounds, readOnly, asName, qs, ready } = useReviewTarget();
  const isChair = profile?.role === "chair" || profile?.role === "administrator";
  // The second round has its own accent (purple, same family as the Diocese palette); see tokens.css.
  useEffect(() => {
    if (round === 2) document.body.dataset.round = "2";
    return () => {
      delete document.body.dataset.round;
    };
  }, [round]);
  const both = rounds.includes(1) && rounds.includes(2);
  return (
    <>
      <div className="no-print">
        <SignedInHeader role={round === 2 ? "Reviewer, second round" : "Reviewer"} />
      </div>
      <main id="main" tabIndex={-1}>
        <div className="container page stack">
          {readOnly && (
            <div className="banner no-print" role="status">
              <span>
                You are looking at {asName ?? "a reader"}'s screens, {round === 2 ? "second" : "first"} round. This is a read-only view: nothing you do here changes their work.{" "}
                <Link to="/chair/assignments">Back to the chair screens</Link>
              </span>
            </div>
          )}
          <nav className="chair-nav no-print" aria-label="Reviewer">
            <NavLink to={`/review${qs()}`} end>
              {readOnly ? "Their applications" : "My applications"}
            </NavLink>
            {!readOnly && <NavLink to={`/review/picks${qs()}`}>My top picks</NavLink>}
            {isChair && !readOnly && <NavLink to="/chair">Chair screens</NavLink>}
          </nav>
          {ready && (both || round === 2) && (
            <div className="round-bar no-print">
              {both ? (
                <div className="chips" role="group" aria-label="Round">
                  <Link className="chip" aria-pressed={round === 1} to={`/review${qs(1)}`}>
                    First round
                  </Link>
                  <Link className="chip" aria-pressed={round === 2} to={`/review${qs(2)}`}>
                    Second round
                  </Link>
                </div>
              ) : (
                <span className="round-tag">Second round</span>
              )}
              {round === 2 && <span className="hint">Second-round files are scored fresh. Nothing from the first round is shown.</span>}
            </div>
          )}
          {children}
        </div>
      </main>
    </>
  );
}
