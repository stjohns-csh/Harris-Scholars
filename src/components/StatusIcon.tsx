export type Tone = "done" | "progress" | "waiting" | "alert";

const COLORS: Record<Tone, string> = {
  done: "var(--done-fg)",
  progress: "var(--progress-fg)",
  waiting: "var(--wait-fg)",
  alert: "var(--alert-fg)",
};

/** Decorative icon. The words next to it carry the meaning, so it is hidden from screen readers. */
export function StatusIcon({ tone, size = 20 }: { tone: Tone; size?: number }) {
  const c = COLORS[tone];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false" style={{ flex: "none" }}>
      {tone === "done" && (
        <>
          <circle cx="12" cy="12" r="12" fill={c} />
          <path d="M7 12.5 L10.5 16 L17 8.5" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      {tone === "progress" && (
        <>
          <circle cx="12" cy="12" r="10.5" fill="none" stroke={c} strokeWidth="2.4" />
          <path d="M12 1.5 A10.5 10.5 0 0 1 12 22.5 Z" fill={c} />
        </>
      )}
      {tone === "waiting" && (
        <>
          <circle cx="12" cy="12" r="10.5" fill="none" stroke={c} strokeWidth="2.4" />
          <path d="M12 6 V12 L16 14" fill="none" stroke={c} strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}
      {tone === "alert" && (
        <>
          <circle cx="12" cy="12" r="12" fill={c} />
          <path d="M12 6.5 V13" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="12" cy="17.5" r="1.7" fill="#fff" />
        </>
      )}
    </svg>
  );
}
