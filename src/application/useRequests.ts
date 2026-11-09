import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

/** What the student may know about each person they asked: a name and whether the item has arrived. Never the file or a letter's words. */
export interface RequestRow {
  id: string;
  kind: "transcript" | "letter";
  slot: number;
  state: "waiting" | "uploaded" | "problem";
  entered_name: string | null;
  last_sent_at: string | null;
  uploaded_at: string | null;
}

export type NudgeStatus = "sent" | "too_soon" | "received" | "not_emailed_yet" | "not_sent_test_mode" | "closed" | "error";

export function useRequests(applicationId: string | null) {
  const [rows, setRows] = useState<RequestRow[]>([]);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    if (!applicationId) return;
    const { data, error } = await supabase
      .from("upload_requests")
      .select("id, kind, slot, state, entered_name, last_sent_at, uploaded_at")
      .eq("application_id", applicationId);
    if (!error && data) {
      const order = (r: RequestRow) => (r.kind === "transcript" ? 0 : r.slot);
      setRows([...(data as RequestRow[])].sort((a, b) => order(a) - order(b)));
    }
    setLoaded(true);
  }, [applicationId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  /** Asks the server to send a reminder. Returns what happened, and the date a new reminder is allowed when it was too soon. */
  async function nudge(row: RequestRow): Promise<{ status: NudgeStatus; nextDate: string | null }> {
    try {
      const { data, error } = await supabase.functions.invoke("nudge-request", {
        body: { application_id: applicationId, kind: row.kind, slot: row.slot },
      });
      if (error || !data || data.ok !== true) return { status: "error", nextDate: null };
      await reload();
      return { status: data.status as NudgeStatus, nextDate: (data.next_date as string | undefined) ?? null };
    } catch {
      return { status: "error", nextDate: null };
    }
  }

  return { rows, loaded, reload, nudge };
}
