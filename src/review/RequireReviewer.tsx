import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { RequireAuth } from "../auth/RequireAuth";
import { useAuth } from "../auth/AuthProvider";
import { SignedInHeader } from "../components/Layout";
import { BLIND_REVIEW } from "../config";
import { applicantName, type ChairApp } from "../chair/useChair";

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
  const isChair = profile?.role === "chair" || profile?.role === "administrator";
  return (
    <>
      <div className="no-print">
        <SignedInHeader role="Reviewer" />
      </div>
      <main id="main" tabIndex={-1}>
        <div className="container page stack">
          <nav className="chair-nav no-print" aria-label="Reviewer">
            <NavLink to="/review" end>
              My applications
            </NavLink>
            <NavLink to="/review/picks">My top picks</NavLink>
            {isChair && <NavLink to="/chair">Chair screens</NavLink>}
          </nav>
          {children}
        </div>
      </main>
    </>
  );
}
