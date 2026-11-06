import { useLayoutEffect } from "react";
import { NavLink, Link, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { DIOCESE, PROGRAM_NAME } from "../config";

const NAV = [
  { to: "/", label: "Home", end: true },
  { to: "/eligibility", label: "Eligibility" },
  { to: "/dates", label: "Key dates" },
  { to: "/faq", label: "FAQ" },
  { to: "/past-recipients", label: "Past recipients" },
  { to: "/contact", label: "Contact" },
  { to: "/sign-in", label: "Sign in" },
];

export function Layout() {
  // Public pages use the diocese look; signed-in pages (which do not use Layout) keep the Calm look.
  useLayoutEffect(() => {
    document.body.dataset.theme = "diocese";
    return () => {
      delete document.body.dataset.theme;
    };
  }, []);
  return (
    <>
      <a href="#main" className="skip-link">
        Skip to main content
      </a>
      <header className="site-header">
        <div className="container inner">
          <Link to="/" className="wordmark">
            <span>
              Barbara C. Harris Scholars
              <span className="role-label">{DIOCESE}</span>
            </span>
          </Link>
          <nav className="site-nav" aria-label="Main">
            <ul>
              {NAV.map((n) => (
                <li key={n.to}>
                  <NavLink to={n.to} end={n.end}>
                    {n.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        <div className="container page">
          <Outlet />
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

/** Signed-in screens: same header look, with the person's role under the wordmark. */
export function SignedInHeader({ role }: { role: string }) {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  async function onSignOut() {
    await signOut();
    navigate("/");
  }
  return (
    <header className="site-header">
      <div className="container inner">
        <span className="wordmark">
          <span>
            Barbara C. Harris Scholars
            <span className="role-label">{role}</span>
          </span>
        </span>
        <button type="button" className="btn btn-secondary" onClick={onSignOut}>
          Sign out
        </button>
      </div>
    </header>
  );
}
