import { ButtonLink } from "../components/Button";
import { DraftNote } from "../components/DraftNote";

export function Eligibility() {
  return (
    <div className="stack">
      <h1>Eligibility</h1>
      <p className="lede">You may apply if all of these are true.</p>
      <p>
        <DraftNote>Adapted from dioceseli.org/reparations and the 2026 application; needs approval</DraftNote>
      </p>
      <ul>
        <li>
          You are of Black, African American, and/or Caribbean American descent, and directly descended from African people who were enslaved in the United States or the
          Caribbean.
        </li>
        <li>You are a U.S. citizen or hold permanent resident status.</li>
        <li>You live in the Episcopal Diocese of Long Island: Brooklyn, Queens, Nassau or Suffolk County.</li>
        <li>You are starting or continuing study at an accredited college or university, or in an advanced vocational or trade program.</li>
        <li>You have not received this award before.</li>
      </ul>
      <p>
        <strong>You do not need to be a member of the Episcopal Church or any other religious group to apply.</strong> Applicants who belong to an Episcopal parish receive some
        additional consideration from the committee.{" "}
        <DraftNote>The committee must confirm exactly how Episcopal membership counts, and approve this sentence</DraftNote>
      </p>
      <p>
        The committee looks for scholarly achievement, leadership, community involvement and a commitment to continuing education.
      </p>
      <p className="muted">
        <DraftNote>Vocational and trade applicants: confirm whether any extra requirements apply</DraftNote>
      </p>

      <h2>What you will need</h2>
      <ul>
        <li>Your completed application form</li>
        <li>A 500-word essay</li>
        <li>Your most recent transcript from the school you now attend (your counselor normally uploads this)</li>
        <li>Two letters of recommendation, not from family members</li>
      </ul>

      <ButtonLink to="/sign-in" large>
        Start your application
      </ButtonLink>
    </div>
  );
}
