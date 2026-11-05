/** Progress by pieces, for example "3 of 5 pieces ready". Not by step number. */
export function ProgressBar({ done, total, noun = "pieces ready", note }: { done: number; total: number; noun?: string; note?: string }) {
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);
  return (
    <div>
      <div className="progress-meta">
        <span>
          {done} of {total} {noun}
        </span>
        {note && <span>{note}</span>}
      </div>
      <div className="progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label={`${done} of ${total} ${noun}`}>
        <div className="progress-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
