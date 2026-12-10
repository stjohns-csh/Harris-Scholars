import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

export interface CycleRow {
  id: string;
  year: number;
  is_open: boolean;
  closed_at: string | null;
  retention_months: number | null;
  purge_delete_accounts: boolean;
  exported_at: string | null;
  purged_at: string | null;
}

export interface DeletionRow {
  id: string;
  scope: "cycle" | "applicant";
  cycle_id: string | null;
  application_id: string | null;
  applicant_label: string | null;
  delete_account: boolean;
  source: "chair" | "schedule";
  requested_at: string;
  execute_after: string;
  cancelled_at: string | null;
  executed_at: string | null;
  last_error: string | null;
}

export function useCycles() {
  const [cycles, setCycles] = useState<CycleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    const { data } = await supabase
      .from("cycles")
      .select("id, year, is_open, closed_at, retention_months, purge_delete_accounts, exported_at, purged_at")
      .order("year", { ascending: false });
    setCycles((data ?? []) as CycleRow[]);
    setLoading(false);
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { cycles, loading, reload };
}

export function useDeletionRequests() {
  const [requests, setRequests] = useState<DeletionRow[]>([]);
  const reload = useCallback(async () => {
    const { data } = await supabase
      .from("deletion_requests")
      .select("id, scope, cycle_id, application_id, applicant_label, delete_account, source, requested_at, execute_after, cancelled_at, executed_at, last_error")
      .order("requested_at", { ascending: false });
    setRequests((data ?? []) as DeletionRow[]);
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { requests, reload };
}

/** What a person sees when the database refuses something: its own plain sentence, or a general one. */
export function plainError(message: string | undefined): string {
  if (!message) return "That did not work. Nothing was changed.";
  const known = [
    "Only the chair can do this",
    "Close the cycle first",
    "Save the records and record the export first",
    "The confirmation words did not match",
    "Cancel the scheduled deletion first",
    "Choose how many months",
    "This cycle",
  ];
  return known.some((k) => message.includes(k)) ? message : "That did not work. Nothing was changed.";
}

export function addMonths(iso: string, months: number): Date {
  const d = new Date(iso);
  d.setMonth(d.getMonth() + months);
  return d;
}

export function isOpenRequest(r: DeletionRow): boolean {
  return r.cancelled_at === null && r.executed_at === null;
}
