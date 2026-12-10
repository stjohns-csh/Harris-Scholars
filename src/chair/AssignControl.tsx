import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { StatusBadge } from "../components/StatusBadge";
import { PLACEMENT_LABEL, ROUND_LABEL, type Assignments, type Placement, type Round } from "./useAssignments";

/** The readers on one file for one round: who has it, how far they are, a remove button, and a drop-down to add someone. */
export function AssignControl({ appId, round, data, label }: { appId: string; round: Round; data: Assignments; label?: string }) {
  const selectId = useId();
  const [confirming, setConfirming] = useState<string | null>(null);
  const current = data.forApplication(appId, round);
  const taken = new Set(current.map((p) => p.reader.key));
  const options = data.readers.filter((r) => !taken.has(r.key));
  const heading = label ?? ROUND_LABEL[round];

  async function remove(p: Placement) {
    const started = p.state === "scored" || p.state === "started";
    const id = p.reader.key;
    if (started && confirming !== id) {
      setConfirming(id);
      return;
    }
    setConfirming(null);
    await data.unassign(p);
  }

  return (
    <div className="assign">
      <div className="group-title">{heading}</div>
      <div className="group">
        {current.length === 0 && <div className="assign-row hint">No one yet</div>}
        {current.map((p) => {
          const s = PLACEMENT_LABEL[p.state];
          const asking = confirming === p.reader.key;
          return (
            <div key={p.reader.key} className="assign-row">
              <span className="grow">{p.reader.name}</span>
              <StatusBadge tone={s.tone}>{s.label}</StatusBadge>
              {p.reader.userId && (
                <Link to={`/review/${appId}?as=${p.reader.userId}${round === 2 ? "&round=2" : ""}`} className="btn btn-secondary" aria-label={`See ${p.reader.name}'s view of this file`}>
                  See their view
                </Link>
              )}
              <button type="button" className="btn btn-secondary" disabled={data.busy} onClick={() => void remove(p)} aria-label={`Remove ${p.reader.name} from this file, ${heading.toLowerCase()}`}>
                {asking ? "Yes, remove (their score stays on file)" : "Remove"}
              </button>
              {asking && (
                <button type="button" className="btn btn-secondary" onClick={() => setConfirming(null)}>
                  Keep
                </button>
              )}
            </div>
          );
        })}
        <div className="assign-row">
          <label className="grow" htmlFor={selectId}>
            Add a reader
          </label>
          <select
            id={selectId}
            className="input assign-select"
            value=""
            disabled={data.busy || options.length === 0}
            onChange={(e) => {
              const v = e.target.value;
              if (v !== "") void data.assign(appId, v, round);
            }}
          >
            <option value="">{options.length === 0 ? "Everyone has this file" : "Choose a reader…"}</option>
            {options.map((r) => {
              const knows = data.knows(r, appId);
              return (
                <option key={r.key} value={r.key} disabled={knows}>
                  {r.name}
                  {knows ? " (knows this applicant)" : round === 2 && data.readInFirstRound(r, appId) ? " (read it in the first round)" : r.userId ? "" : " (not signed in yet)"}
                </option>
              );
            })}
          </select>
        </div>
      </div>
    </div>
  );
}
