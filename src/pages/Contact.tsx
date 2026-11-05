import { DraftNote } from "../components/DraftNote";
import { DIOCESE } from "../config";

export function Contact() {
  return (
    <div className="stack">
      <h1>Contact</h1>
      <p className="lede">Questions about the scholarship or your application? We are glad to help.</p>
      <div className="card">
        <dl className="facts">
          <dt>Email</dt>
          <dd>
            [Program email to be confirmed] <DraftNote>Last year: HarrisScholars@dioceseli.org</DraftNote>
          </dd>
          <dt>By mail</dt>
          <dd>
            [Mailing address to be confirmed] <DraftNote>Needs decision</DraftNote>
          </dd>
          <dt>Program</dt>
          <dd>{DIOCESE}</dd>
        </dl>
      </div>
    </div>
  );
}
