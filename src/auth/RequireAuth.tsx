import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { Button } from "../components/Button";
import { useAuth } from "./AuthProvider";

/** Sends signed-out visitors to the sign-in page. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { loading, session, profile, error } = useAuth();
  if (loading) {
    return (
      <div className="container page" role="status">
        <p>One moment…</p>
      </div>
    );
  }
  if (!session) return <Navigate to="/sign-in" replace />;
  if (error || !profile) {
    return (
      <div className="container page stack" role="alert">
        <h1>Something went wrong</h1>
        <p>{error ?? "We could not load your account."}</p>
        <Button onClick={() => window.location.reload()}>Try again</Button>
      </div>
    );
  }
  return <>{children}</>;
}
