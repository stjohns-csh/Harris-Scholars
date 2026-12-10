/** A plain progress bar with its words beside it. */
export function Progress({ done, total, label }: { done: number; total: number; label: string }) {
  const pct = total === 0 ? 0 : Math.round((100 * done) / total);
  return (
    <div className="progress">
      <div className="progress-track" role="img" aria-label={label}>
        <div className="progress-fill" style={{ width: `${pct}%` }} />
      </div>
      <div className="progress-label">{label}</div>
    </div>
  );
}
