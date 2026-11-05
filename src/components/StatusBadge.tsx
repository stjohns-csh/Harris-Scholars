import { StatusIcon, type Tone } from "./StatusIcon";

/** A status always shows an icon and words, never color alone. */
export function StatusBadge({ tone, children }: { tone: Tone; children: string }) {
  return (
    <span className={`badge badge-${tone}`}>
      <StatusIcon tone={tone} size={16} />
      {children}
    </span>
  );
}

/** Quiet outline label, for things like "Draft" or "Academic track". */
export function PlainBadge({ children }: { children: string }) {
  return <span className="badge badge-plain">{children}</span>;
}

export function TrackBadge({ children }: { children: string }) {
  return <span className="badge badge-progress">{children}</span>;
}
