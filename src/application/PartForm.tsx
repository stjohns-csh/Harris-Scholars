import { DraftNote } from "../components/DraftNote";
import { isVisible, withDerived, wordCount, type Answers, type Field, type Part } from "./schema";

interface Props {
  part: Part;
  answers: Answers;
  onChange: (patch: Answers) => void;
}

function asString(v: string | string[] | undefined): string {
  return typeof v === "string" ? v : "";
}
function asList(v: string | string[] | undefined): string[] {
  return Array.isArray(v) ? v : [];
}

function Label({ field, htmlFor }: { field: Field; htmlFor?: string }) {
  return (
    <>
      {htmlFor ? <label htmlFor={htmlFor}>{field.label}</label> : <span className="label">{field.label}</span>}
      {!field.required && <span className="hint">Optional</span>}
      {field.hint && <span className="hint">{field.hint}</span>}
      {field.draft && (
        <span>
          <DraftNote>{field.draft}</DraftNote>
        </span>
      )}
    </>
  );
}

function FieldView({ field, answers, onChange }: { field: Field; answers: Answers; onChange: (patch: Answers) => void }) {
  const id = `f-${field.key}`;
  const value = answers[field.key];

  if (field.kind === "text") {
    return (
      <div className="field">
        <Label field={field} htmlFor={id} />
        <input
          id={id}
          className="input"
          type={field.inputType ?? "text"}
          inputMode={field.inputType === "tel" ? "tel" : field.inputType === "email" ? "email" : undefined}
          autoComplete={field.autoComplete}
          value={asString(value)}
          onChange={(e) => onChange({ [field.key]: e.target.value })}
        />
      </div>
    );
  }

  if (field.kind === "textarea") {
    const text = asString(value);
    const words = wordCount(text);
    const over = field.maxWords !== undefined && words > field.maxWords;
    return (
      <div className="field">
        <Label field={field} htmlFor={id} />
        <textarea
          id={id}
          className="input textarea"
          rows={field.rows ?? 3}
          value={text}
          aria-describedby={field.maxWords ? `${id}-count` : undefined}
          onChange={(e) => onChange({ [field.key]: e.target.value })}
        />
        {field.maxWords && (
          <span id={`${id}-count`} className={`word-count ${over ? "is-over" : ""}`} aria-live="polite">
            {over ? `${words} words. That is ${words - field.maxWords} over the ${field.maxWords}-word limit.` : `${words} of ${field.maxWords} words`}
          </span>
        )}
      </div>
    );
  }

  if (field.kind === "radio") {
    return (
      <fieldset className="field choices">
        <legend>
          <Label field={field} />
        </legend>
        {field.options.map((o) => (
          <label key={o.value} className="choice">
            <input type="radio" name={id} value={o.value} checked={value === o.value} onChange={() => onChange({ [field.key]: o.value })} />
            <span>{o.label}</span>
          </label>
        ))}
      </fieldset>
    );
  }

  if (field.kind === "checks") {
    const chosen = asList(value);
    return (
      <fieldset className="field choices">
        <legend>
          <Label field={field} />
        </legend>
        {field.options.map((o) => (
          <label key={o.value} className="choice">
            <input
              type="checkbox"
              checked={chosen.includes(o.value)}
              onChange={(e) => onChange({ [field.key]: e.target.checked ? [...chosen, o.value] : chosen.filter((c) => c !== o.value) })}
            />
            <span>{o.label}</span>
          </label>
        ))}
      </fieldset>
    );
  }

  // list: one blank box is always showing, up to the maximum
  const items = asList(value);
  const shown = Math.min(field.max, items.length + 1);
  function setItem(i: number, text: string) {
    const next = items.slice();
    while (next.length <= i) next.push("");
    next[i] = text;
    while (next.length > 0 && next[next.length - 1].trim() === "") next.pop();
    onChange({ [field.key]: next });
  }
  return (
    <fieldset className="field">
      <legend>
        <Label field={field} />
      </legend>
      {Array.from({ length: shown }, (_, i) => (
        <div key={i} className="field">
          <label htmlFor={`${id}-${i}`} className="hint">
            {field.itemLabel} {i + 1}
          </label>
          <input id={`${id}-${i}`} className="input" type="text" value={items[i] ?? ""} onChange={(e) => setItem(i, e.target.value)} />
        </div>
      ))}
    </fieldset>
  );
}

/** Draws one part of the application from its description in schema.ts. */
export function PartForm({ part, answers, onChange }: Props) {
  const shown = withDerived(answers);
  return (
    <div className="stack">
      {part.items
        .filter((item) => isVisible(item, shown))
        .map((item, i) => {
          if (item.kind === "heading") {
            return (
              <div key={`h${i}`} className="stack-tight">
                <h2>{item.text}</h2>
                {item.note && <p className="muted small">{item.note}</p>}
              </div>
            );
          }
          return <FieldView key={item.key} field={item} answers={shown} onChange={onChange} />;
        })}
    </div>
  );
}
