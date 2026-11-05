import { DeadlineBanner } from "../components/DeadlineBanner";
import { StatusBadge } from "../components/StatusBadge";
import { KEY_DATES } from "../config";

/** A stacked list rather than a table, so the status is never pushed off-screen on a phone. */
export function Dates() {
  return (
    <div className="stack">
      <h1>Key dates</h1>
      <DeadlineBanner />
      <p className="muted">
        The April 16 deadline and the May 22 meeting are firm. The review windows in between are our current plan and may change; we will update this page.
      </p>
      <ul className="checklist" aria-label="Key dates for the 2027 scholarship cycle">
        {KEY_DATES.map((d) => (
          <li key={d.event} style={{ flexWrap: "wrap", alignItems: "flex-start", padding: "14px" }}>
            <div style={{ flex: "1 1 280px", minWidth: 0 }}>
              <div className="check-label">{d.date}</div>
              <div>{d.event}</div>
            </div>
            <StatusBadge tone={d.status === "Set" ? "done" : d.status === "Proposed" ? "progress" : "waiting"}>{d.status}</StatusBadge>
          </li>
        ))}
      </ul>
    </div>
  );
}
