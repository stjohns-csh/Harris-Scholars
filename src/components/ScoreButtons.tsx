import { useId } from "react";

/**
 * One rubric row. Uses real radio buttons so keyboards, screen readers and phones all work.
 * Options are the rubric's own values, for example ["1","2","3","4","5"] or ["2.0","2.5","3.0","3.5","4.0"].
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
  return (
    <fieldset className="score-group" disabled={disabled}>
      <legend>{label}</legend>
      {hint && <div className="hint">{hint}</div>}
      <div className={"score-options" + (options.some((o) => o.length > 4) ? " is-words" : "")}>
        {options.map((o) => (
          <label key={o}>
            <input type="radio" name={name} value={o} checked={value === o} onChange={() => onChange(o)} />
            <span>{o}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
