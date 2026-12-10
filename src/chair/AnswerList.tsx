import { PARTS, isVisible, withDerived, type Answers, type Field } from "../application/schema";

export function answerText(f: Field, v: string | string[] | undefined): string {
  if (v === undefined) return "";
  if (f.kind === "radio") return f.options.find((o) => o.value === v)?.label ?? String(v);
  if (f.kind === "checks") {
    const list = Array.isArray(v) ? v : [v];
    return list.map((x) => f.options.find((o) => o.value === x)?.label ?? x).join(", ");
  }
  if (Array.isArray(v)) return v.filter((x) => x.trim() !== "").join("; ");
  return v.trim();
}

/** Everything the applicant answered, part by part, in the words of the form. The essay is shown separately. */
export function AnswerList({ answers, compact = false, fromPart = 1, toPart = 99 }: { answers: Answers; compact?: boolean; fromPart?: number; toPart?: number }) {
  const derived = withDerived(answers);
  return (
    <>
      {PARTS.filter((p) => p.built && p.slug !== "submit" && p.n >= fromPart && p.n <= toPart).map((part) => {
        const rows: { key: string; heading?: string; label?: string; value?: string }[] = [];
        for (const item of part.items) {
          if (!isVisible(item, derived)) continue;
          if (item.kind === "heading") {
            rows.push({ key: `h-${rows.length}`, heading: item.text });
            continue;
          }
          if (item.key === "essay") continue;
          const value = answerText(item, derived[item.key]);
          if (value !== "") rows.push({ key: item.key, label: item.label, value });
        }
        const hasAnswers = rows.some((r) => r.label);
        return (
          <section key={part.slug} className={compact ? "print-part" : "card stack"}>
            <h2 style={{ margin: 0 }}>
              {part.n}. {part.title}
            </h2>
            {!hasAnswers && <p className="hint">Nothing entered in this part.</p>}
            <dl className="answers">
              {rows.map((r) =>
                r.heading ? (
                  rows.some((x, i) => x.label && i > rows.indexOf(r)) ? (
                    <dt key={r.key} className="answers-heading">
                      {r.heading}
                    </dt>
                  ) : null
                ) : (
                  <div key={r.key} className="answers-row">
                    <dt>{r.label}</dt>
                    <dd>{r.value}</dd>
                  </div>
                ),
              )}
            </dl>
          </section>
        );
      })}
    </>
  );
}
