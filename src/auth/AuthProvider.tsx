import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase, supabaseReady } from "../lib/supabase";

export interface Profile {
  id: string;
  role: string;
  full_name: string | null;
  email: string | null;
}

interface AuthState {
  loading: boolean;
  session: Session | null;
  profile: Profile | null;
  error: string | null;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, role, full_name, email")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  return (data as Profile | null) ?? null;
}

async function loadOrCreateProfileOnce(session: Session): Promise<Profile> {
  const existing = await fetchProfile(session.user.id);
  if (existing) return existing;

  const { data: created, error: insertError } = await supabase
    .from("profiles")
    .insert({ id: session.user.id, role: "student", email: session.user.email ?? null })
    .select("id, role, full_name, email")
    .single();
  if (!insertError) return created as Profile;
  // 23505 = the row already exists (another request created it a moment ago). That is fine: read it.
  if (insertError.code === "23505") {
    const again = await fetchProfile(session.user.id);
    if (again) return again;
  }
  throw insertError;
}

// Several parts of the app can ask at the same moment right after sign-in; share one request per person.
const inFlight = new Map<string, Promise<Profile>>();

/** Finds the person's profile row, or creates it (role student) the first time they sign in. */
function loadOrCreateProfile(session: Session): Promise<Profile> {
  const key = session.user.id;
  let pending = inFlight.get(key);
  if (!pending) {
    pending = loadOrCreateProfileOnce(session).finally(() => inFlight.delete(key));
    inFlight.set(key, pending);
  }
  return pending;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(supabaseReady);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabaseReady) return;
    let active = true;

    async function apply(next: Session | null) {
      if (!active) return;
      setSession(next);
      if (!next) {
        setProfile(null);
        setError(null);
        setLoading(false);
        return;
      }
      try {
        const p = await loadOrCreateProfile(next);
        if (active) {
          setProfile(p);
          setError(null);
        }
      } catch {
        if (active) setError("We could not load your account. Please try again in a moment.");
      } finally {
        if (active) setLoading(false);
      }
    }

    supabase.auth.getSession().then(({ data }) => apply(data.session));
    // Defer the work so the auth library is never called from inside its own callback.
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setTimeout(() => apply(next), 0);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  async function signOut() {
    await supabase.auth.signOut();
  }

  return <AuthContext.Provider value={{ loading, session, profile, error, signOut }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
