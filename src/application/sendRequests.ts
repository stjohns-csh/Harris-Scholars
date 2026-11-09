import { supabase } from "../lib/supabase";

/**
 * Asks the server to email the counselor and recommenders their private upload links.
 * The server does the work only for people not yet emailed (or whose address changed), so it is safe to call
 * more than once. It never blocks the student: a failure is logged and tried again later (after part 6 and after submit).
 */
export async function sendRequests(applicationId: string): Promise<void> {
  try {
    const { error } = await supabase.functions.invoke("send-requests", { body: { application_id: applicationId } });
    if (error) console.warn("Could not send the upload requests yet:", error.message);
  } catch (e) {
    console.warn("Could not send the upload requests yet:", e);
  }
}
