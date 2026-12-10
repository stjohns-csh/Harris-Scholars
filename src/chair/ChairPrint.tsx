import { Link, useLocation, useParams } from "react-router-dom";
import { Button } from "../components/Button";
import { formatDay } from "../lib/dates";
import { wordCount } from "../application/schema";
import { AnswerList } from "./AnswerList";
import { FaithCard } from "./FaithCard";
import { PdfPages } from "./PdfPages";
import { RequireChair } from "./RequireChair";
import { RequireReviewer, reviewName } from "../review/RequireReviewer";
import { applicantName, isPdf, useChairApplication, type ChairFile } from "./useChair";

function kindLabel(kind: string): string {
  return kind === "transcript" ? "Transcript" : kind === "letter" ? "Recommendation letter" : "Attached file";
}

function FilePages({ file }: { file: ChairFile }) {
  const label = `${kindLabel(file.kind)}${file.original_name ? ` (${file.original_name})` : ""}`;
  if (!file.url) return <p role="alert">We could not open {label}.</p>;
  if (isPdf(file)) return <PdfPages url={file.url} label={label} />;
  return <img src={file.url} alt={label} className="print-page-image" />;
}

function PrintPacket() {
  const { id } = useParams();
  const reviewing = useLocation().pathname.startsWith("/review");
  const { app, files, loading, problem } = useChairApplication(id);
  if (loading || !app) {
    return <main className="container page">{problem ? <p role="alert">{problem}</p> : <p role="status">Preparing the application…</p>}</main>;
  }
  // The transcript first, then the letters, then anything else.
  const rank = (f: ChairFile) => (f.kind === "transcript" ? 0 : f.kind === "letter" ? 1 : 2);
  const ordered = [...files].sort((a, b) => rank(a) - rank(b));
  return (
    <main id="main" className="print-packet" tabIndex={-1}>
      <div className="no-print row">
        <Link to={reviewing ? `/review/${app.id}` : `/chair/applications/${app.id}`}>← Back to the application</Link>
        <Button onClick={() => window.print()}>Print</Button>
      </div>
      <p className="no-print hint">
        The transcript and letters are included below. Wait until every page has appeared before you print.
      </p>
      <header>
        <h1>{reviewing ? reviewName(app) : applicantName(app)}</h1>
        <p>
          Barbara C. Harris Scholars. {app.track === "academic" ? "Academic" : "Vocational"} track.
          {app.submitted_at ? ` Submitted ${formatDay(app.submitted_at)}.` : ""}
        </p>
      </header>
      <FaithCard answers={app.answers} />
      <AnswerList answers={app.answers} compact />
      <section className="print-part">
        <h2>Essay</h2>
        {app.essay ? (
          <>
            <p className="hint">{wordCount(app.essay)} words</p>
            {app.essay.split(/\n{2,}/).map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </>
        ) : (
          <p>No essay has been entered.</p>
        )}
      </section>
      {ordered.map((f) => (
        <section key={f.id} className="print-file">
          <h2>{kindLabel(f.kind)}</h2>
          <FilePages file={f} />
        </section>
      ))}
      {ordered.length === 0 && <p>No transcript or letters have been received yet.</p>}
    </main>
  );
}

export function ChairPrint() {
  return (
    <RequireChair>
      <PrintPacket />
    </RequireChair>
  );
}

export function ReviewPrint() {
  return (
    <RequireReviewer>
      <PrintPacket />
    </RequireReviewer>
  );
}
