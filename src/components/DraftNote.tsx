import type { ReactNode } from "react";

/**
 * Marks wording that has not been approved. Search the code for "DraftNote" before launch:
 * every use must be resolved or removed.
 */
export function DraftNote({ children = "Draft wording, needs approval" }: { children?: ReactNode }) {
  return <span className="draft-note">{children}</span>;
}
