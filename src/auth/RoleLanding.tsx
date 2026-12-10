import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "./AuthProvider";

/** After sign-in everyone arrives at /apply. Staff go to their own screens; applicants stay. */
export function RoleLanding({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  if (profile?.role === "chair" || profile?.role === "administrator") return <Navigate to="/chair" replace />;
  if (profile?.role === "reviewer") return <Navigate to="/review" replace />;
  return <>{children}</>;
}
