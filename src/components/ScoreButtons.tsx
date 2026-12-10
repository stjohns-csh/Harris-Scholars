import { useId, useState } from "react";

/** A rubric hint longer than this folds behind a "Scoring guide" button on the label line, so each score line stays short. */
const LONG_HINT = 80;

/**
 * One rubric row. Uses real radio buttons so keyboards, screen readers and phones all work.
 * Options are the rubric's own values, for example ["1","2","3","4","5"] or ["2.0","2.5","3.0","3.5","4.0"].
 * Word labels (none, minimal, contributed ...) are laid out three to a line (see .score-options.is-words in base.css).
 */
export function ScoreButtons({
  label,
  hint,
  options,
  value,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  options: string[];
  value: string | null;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  const name = useId();
  const guideId = useId();
  const [guideOpen, setGuideOpen] = useState(false);
  const longHint = Boolean(hint && hint.length > LONG_HINT);
  return (
    <div className={"score-line" + (longHint ? " has-guide" : "")}>
      {/* The guide button sits outside the fieldset so it still works when the fieldset is disabled (a chair's read-only view). */}
      {longHint && (
        <button type="button" className="score-info" aria-expanded={guideOpen} aria-controls={guideId} onClick={() => setGuideOpen(!guideOpen)}>
          Scoring guide
          <span aria-hidden="true">{guideOpen ? " ▴" : " ▾"}</span>
        </button>
      )}
      <fieldset className="score-group" disabled={disabled}>
        <legend>{label}</legend>
        {hint && (!longHint || guideOpen) && (
          <div className="hint" id={guideId}>
            {hint}
          </div>
        )}
        <div className={"score-options" + (options.some((o) => o.length > 4) ? " is-words" : "")}>
          {options.map((o) => (
            <label key={o}>
              <input type="radio" name={name} value={o} checked={value === o} onChange={() => onChange(o)} />
              <span>{o}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
