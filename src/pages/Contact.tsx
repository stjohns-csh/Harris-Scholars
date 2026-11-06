import { Link } from "react-router-dom";
import { DraftNote } from "../components/DraftNote";
import { CONTACT_EMAIL, CONTACT_EMAIL_IS_TEMPORARY, DIOCESE } from "../config";

export function Contact() {
  return (
    <div className="stack">
      <h1>Contact</h1>
      <p className="lede">Questions about the scholarship or your application? We are glad to help.</p>
      <div className="card">
        <dl className="facts">
          <dt>Email</dt>
          <dd>
            <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>{" "}
            {CONTACT_EMAIL_IS_TEMPORARY && <DraftNote>Temporary address; will become HarrisScholars@dioceseli.org</DraftNote>}
          </dd>
          <dt>By mail</dt>
          <dd>
            [Mailing address to be confirmed] <DraftNote>Needs decision</DraftNote>
          </dd>
          <dt>Committee</dt>
          <dd>
            <Link to="/committee">Meet the committee</Link>
          </dd>
          <dt>Program</dt>
          <dd>{DIOCESE}</dd>
        </dl>
      </div>
    </div>
  );
}
