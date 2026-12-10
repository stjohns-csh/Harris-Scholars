import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { RequireAuth } from "../auth/RequireAuth";
import { useAuth } from "../auth/AuthProvider";
import { SignedInHeader } from "../components/Layout";

/** Only the committee chair and an administrator may see the chair screens. The database enforces this too. */
function Gate({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  const ok = profile?.role === "chair" || profile?.role === "administrator";
  if (!ok) {
    return (
      <>
        <SignedInHeader role="Signed in" />
        <main id="main" tabIndex={-1}>
          <div className="container page stack">
            <h1>This page is for the committee chair</h1>
            <p>Please sign in with the chair's email address.</p>
          </div>
        </main>
      </>
    );
  }
  return <>{children}</>;
}

export function RequireChair({ children }: { children: ReactNode }) {
  return (
    <RequireAuth>
      <Gate>{children}</Gate>
    </RequireAuth>
  );
}

/** The chair's header, a small menu, and the page. Nothing here prints. */
export function ChairShell({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="no-print">
        <SignedInHeader role="Chair" />
      </div>
      <main id="main" tabIndex={-1}>
        <div className="container page stack">
          <nav className="chair-nav no-print" aria-label="Chair">
            <NavLink to="/chair" end>
              Applications
            </NavLink>
            <NavLink to="/chair/assignments">Readers</NavLink>
            <NavLink to="/chair/messages">Send a message</NavLink>
            <NavLink to="/chair/records">Records and cleanup</NavLink>
            <NavLink to="/review">My reviewing</NavLink>
          </nav>
          {children}
        </div>
      </main>
    </>
  );
}
