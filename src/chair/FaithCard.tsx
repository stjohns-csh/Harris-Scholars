import type { Answers } from "../application/schema";

const DENOMINATION: Record<string, string> = { episcopalian: "Episcopalian", other: "Other", no_answer: "Chose not to respond" };

function text(v: string | string[] | undefined): string {
  return typeof v === "string" ? v.trim() : "";
}

/** The Episcopal church questions, up front. For the committee's information only; they are not scored. */
export function FaithCard({ answers }: { answers: Answers }) {
  const attends = text(answers.episcopalAttends);
  const denomination = text(answers.denomination);
  const other = text(answers.denominationOther);
  return (
    <section className="card stack">
      <h2 style={{ margin: 0 }}>Faith community</h2>
      <dl className="answers">
        <div className="answers-row">
          <dt>Regularly attends an Episcopal church</dt>
          <dd>{attends === "yes" ? "Yes" : attends === "no" ? "No" : "Not answered"}</dd>
        </div>
        {attends === "yes" && (
          <>
            <div className="answers-row">
              <dt>Which church</dt>
              <dd>{text(answers.episcopalParish) || "Not given"}</dd>
            </div>
            <div className="answers-row">
              <dt>Clergy person who knows them best</dt>
              <dd>{text(answers.episcopalClergy) || "Not given"}</dd>
            </div>
          </>
        )}
        <div className="answers-row">
          <dt>Denomination</dt>
          <dd>{denomination === "other" && other !== "" ? `Other: ${other}` : (DENOMINATION[denomination] ?? "Not answered")}</dd>
        </div>
        {text(answers.parish) !== "" && (
          <div className="answers-row">
            <dt>Parish or place of worship</dt>
            <dd>{text(answers.parish)}</dd>
          </div>
        )}
      </dl>
      <p className="hint">For the committee's information. These answers are not scored.</p>
    </section>
  );
}
