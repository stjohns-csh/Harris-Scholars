import type { ReactNode } from "react";
import { StatusIcon, type Tone } from "./StatusIcon";

export interface ChecklistItem {
  id: string;
  label: string;
  tone: Tone;
  /** Words that say the state, for example "Done" or "Waiting on Ms. Rivera". */
  note: string;
  action?: ReactNode;
}

export function Checklist({ items, label }: { items: ChecklistItem[]; label: string }) {
  return (
    <ul className="checklist" aria-label={label}>
      {items.map((item) => (
        <li key={item.id}>
          <div className="check-main">
            <StatusIcon tone={item.tone} size={24} />
            <div>
              <div className="check-label">{item.label}</div>
              <div className={`check-note tone-${item.tone}`}>{item.note}</div>
            </div>
          </div>
          {item.action}
        </li>
      ))}
    </ul>
  );
}
