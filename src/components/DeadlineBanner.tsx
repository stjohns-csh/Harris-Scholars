import { DEADLINE_LONG, DEADLINE_TIME } from "../config";
import { StatusIcon } from "./StatusIcon";

/** Calm by default. Pass urgent when the deadline is close. */
export function DeadlineBanner({ urgent = false }: { urgent?: boolean }) {
  if (urgent) {
    return (
      <div className="banner banner-urgent" role="note">
        <StatusIcon tone="alert" />
        <span>
          <strong>Due soon:</strong> {DEADLINE_LONG} at {DEADLINE_TIME}.
        </span>
      </div>
    );
  }
  return (
    <div className="banner" role="note">
      <span>
        <strong>Due {DEADLINE_LONG}</strong> at {DEADLINE_TIME}.
      </span>
    </div>
  );
}
