import { Link } from "react-router-dom";
import { deadlineHeadline } from "../lib/deadline";

/**
 * A red bar that stays at the top of the screen as the deadline gets close, while something is still outstanding.
 * It always says in words what is left (never color alone) and disappears when nothing is left to do.
 */
export function DeadlineAlertBar({
  deadlineAt,
  fixEndsAt,
  todo,
  checklistLink = false,
}: {
  deadlineAt: string | null;
  fixEndsAt: string | null;
  todo: string[];
  checklistLink?: boolean;
}) {
  if (!deadlineAt || todo.length === 0) return null;
  const headline = deadlineHeadline(deadlineAt, fixEndsAt);
  if (!headline) return null;
  return (
    <div className="alert-bar" role="region" aria-label="Deadline reminder">
      <div className="container alert-bar-inner">
        <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" focusable="false" style={{ flex: "none" }}>
          <circle cx="12" cy="12" r="11" fill="#fff" />
          <rect x="11" y="6" width="2" height="8" rx="1" fill="#b42318" />
          <circle cx="12" cy="17.5" r="1.4" fill="#b42318" />
        </svg>
        <div>
          <strong>{headline}</strong>
          <div>Still to do: {todo.join("; ")}.</div>
          {checklistLink && (
            <Link to="/apply" className="alert-bar-link">
              Go to your checklist
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
