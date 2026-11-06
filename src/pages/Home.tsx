import { ButtonLink } from "../components/Button";
import { DeadlineBanner } from "../components/DeadlineBanner";
import { DraftNote } from "../components/DraftNote";
import { PROGRAM_LONG_NAME } from "../config";

export function Home() {
  return (
    <div className="stack">
      <h1>{PROGRAM_LONG_NAME}</h1>
      <p className="lede">
        Named for Bishop Barbara C. Harris (1930 to 2020), this program of the Episcopal Diocese of Long Island promotes equity in education by providing financial
        assistance to descendants of enslaved African people in the United States and the Caribbean.
      </p>
      <p>
        <DraftNote>Adapted from dioceseli.org/reparations; needs approval</DraftNote>
      </p>

      <DeadlineBanner />

      <div className="row">
        <ButtonLink to="/sign-in" large>
          Start your application
        </ButtonLink>
        <ButtonLink to="/eligibility" variant="secondary" large>
          Check eligibility
        </ButtonLink>
      </div>

      <section aria-labelledby="tracks" className="stack">
        <h2 id="tracks">Two ways to apply</h2>
        <div className="grid-2">
          <div className="card">
            <h3>Academic track</h3>
            <p>For students starting or continuing study at an accredited college or university.</p>
            <DraftNote>Adapted from dioceseli.org; confirm</DraftNote>
          </div>
          <div className="card">
            <h3>Vocational track</h3>
            <p>For students starting or continuing an advanced vocational program or a trade apprenticeship. Awards are in comparable amounts.</p>
            <DraftNote>Adapted from dioceseli.org; the vocational scoring guide is still a draft</DraftNote>
          </div>
        </div>
      </section>

      <section aria-labelledby="award" className="stack">
        <h2 id="award">The award</h2>
        <p>
          College scholarships are $5,000, given once. The money is paid to the recipient&rsquo;s school or training program, not to the recipient directly.
        </p>
        <p>
          <DraftNote>Adapted from dioceseli.org; confirm amounts for the 2027 cycle</DraftNote>
        </p>
      </section>

      <section aria-labelledby="how" className="stack">
        <h2 id="how">How it works</h2>
        <ol>
          <li>Check that you are eligible.</li>
          <li>Sign in with a link we send to your email. There is no password to remember.</li>
          <li>Fill in the application a little at a time. It saves as you go.</li>
          <li>Name your school counselor and two people who can write letters for you. They upload their parts; you can see when each one arrives.</li>
          <li>Read it over, confirm the essay is your own work, and submit.</li>
        </ol>
        <p className="muted">
          Prefer paper? A printable form will be available here. <DraftNote>Mailing address and rules to confirm</DraftNote>
        </p>
      </section>
    </div>
  );
}
