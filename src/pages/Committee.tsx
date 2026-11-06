import { DraftNote } from "../components/DraftNote";

type Person = { name: string; photo: string; url: string };

const BASE = "https://www.dioceseli.org/who-we-are/";

const CHAIR: Person = {
  name: "Penny Allen Grinage",
  photo: "/committee/penny-grinage.png",
  url: BASE + "penny-allen-grinage-0",
};

const MEMBERS: Person[] = [
  { name: "Dr. Michelle Antionette Chester", photo: "/committee/michelle-chester.jpg", url: BASE + "dr-michelle-antionette-chester" },
  { name: "Dr. Dee J. Laffin", photo: "/committee/dee-laffin.jpg", url: BASE + "dr-dee-j-laffin" },
  { name: "Rebecca Maines", photo: "/committee/rebecca-maines.jpg", url: BASE + "rebecca-maines" },
  { name: "The Very Rev. Gideon L. K. Pollach", photo: "/committee/gideon-pollach.jpg", url: BASE + "very-rev-gideon-l-k-pollach" },
  { name: "Linda Watson-Lorde", photo: "/committee/linda-watson-lorde.jpg", url: BASE + "linda-watson-lorde" },
];

function PersonCard({ p }: { p: Person }) {
  return (
    <li className="person">
      <img src={p.photo} alt={`Photo of ${p.name}`} width={160} height={160} loading="lazy" />
      <a href={p.url}>{p.name}</a>
    </li>
  );
}

export function Committee() {
  return (
    <div className="stack">
      <h1>Meet the committee</h1>
      <p className="lede">
        The scholarship committee reads every application with care and prayer. Select a name to read more on the diocesan
        website. <DraftNote>Draft: names and photos taken from dioceseli.org; needs approval</DraftNote>
      </p>
      <section className="stack" aria-labelledby="chair">
        <h2 id="chair">Committee chair</h2>
        <ul className="people">
          <PersonCard p={CHAIR} />
        </ul>
      </section>
      <section className="stack" aria-labelledby="members">
        <h2 id="members">Committee members</h2>
        <ul className="people">
          {MEMBERS.map((m) => (
            <PersonCard key={m.name} p={m} />
          ))}
        </ul>
      </section>
    </div>
  );
}
