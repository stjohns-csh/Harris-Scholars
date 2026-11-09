import type { ApplicationRow, Cycle } from "../application/useApplication";
import { useRequests } from "../application/useRequests";
import { DeadlineAlertBar } from "./DeadlineAlertBar";

/** The red bar for an applicant: what is still outstanding on their own application and their papers. */
export function StudentAlertBar({ cycle, app, checklistLink = false }: { cycle: Cycle | null; app: ApplicationRow | null; checklistLink?: boolean }) {
  const { rows } = useRequests(app ? app.id : null);
  if (!cycle) return null;

  const todo: string[] = [];
  if (!app) {
    if (cycle.is_open) todo.push("start your application");
  } else if (app.status === "draft") {
    todo.push("finish and submit your application");
  } else if (app.status === "needs_fix") {
    todo.push("fix the problem noted on your application and submit it again");
  }
  if (app && !["not_eligible", "withdrawn"].includes(app.status)) {
    for (const r of rows) {
      if (r.state === "uploaded") continue;
      const what = r.kind === "transcript" ? "transcript" : "recommendation letter";
      todo.push(`the ${what}${r.entered_name ? ` from ${r.entered_name}` : ""} has not arrived`);
    }
  }
  return <DeadlineAlertBar deadlineAt={cycle.deadline_at} fixEndsAt={cycle.fix_window_ends_at} todo={todo} checklistLink={checklistLink} />;
}
