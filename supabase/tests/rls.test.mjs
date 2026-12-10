// Access-rule test. Runs the migration in an in-process Postgres (PGlite) and signs in as each role,
// trying both things each person should be able to do and things they must not.
//   npm run test:rls
//
// Limits: PGlite is Postgres, but Supabase's own pieces (auth, storage, PostgREST) are stubbed here.
// This checks the rules in 0001_core.sql, 0004 and 0005 (résumé). It does not cover 0002_storage.sql, 0006 or real sign-in.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(join(here, "..", p), "utf8");

const db = new PGlite();

// Minimal stand-ins for what Supabase provides.
await db.exec(`
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role anon nologin;
  create role authenticated nologin;
  grant usage on schema public, auth to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
`);
await db.exec(read("migrations/0001_core.sql"));
await db.exec(read("migrations/0004_resume_kind.sql"));
await db.exec(read("migrations/0005_student_resume.sql"));
await db.exec(read("migrations/0008_messages.sql"));

const U = {
  studentA: "00000000-0000-0000-0000-00000000000a",
  studentB: "00000000-0000-0000-0000-00000000000b",
  rev1: "00000000-0000-0000-0000-000000000011",
  rev2: "00000000-0000-0000-0000-000000000012",
  chair: "00000000-0000-0000-0000-0000000000c1",
  admin: "00000000-0000-0000-0000-0000000000ad",
};
const roles = { studentA: "student", studentB: "student", rev1: "reviewer", rev2: "reviewer", chair: "chair", admin: "administrator" };

// Setup as the database owner (bypasses the rules, like a server function would).
for (const [k, id] of Object.entries(U)) {
  await db.query("insert into auth.users (id) values ($1)", [id]);
  await db.query("insert into profiles (id, role, full_name) values ($1, $2, $3)", [id, roles[k], k]);
}
const cycle = (await db.query(`insert into cycles (year, deadline_at, fix_window_ends_at, is_open)
  values (2099, now() + interval '30 days', now() + interval '37 days', true) returning id`)).rows[0].id;

async function addApp(studentId, status, source = "portal") {
  return (await db.query(
    `insert into applications (cycle_id, student_id, source, track, status) values ($1, $2, $3, 'academic', $4) returning id`,
    [cycle, studentId, source, status],
  )).rows[0].id;
}
const appA = await addApp(U.studentA, "draft");
const appB = await addApp(U.studentB, "draft");
const appC = await addApp(null, "ready_for_review", "mailed"); // assigned to rev1
const appD = await addApp(null, "ready_for_review", "mailed"); // assigned to rev2
const appE = await addApp(null, "submitted", "mailed"); // assigned to rev1 but not yet Ready for review
// rev1: first reader of C and E. rev2: first reader of D, and second reader of C.
for (const [app, reviewer, round] of [[appC, U.rev1, 1], [appE, U.rev1, 1], [appD, U.rev2, 1], [appC, U.rev2, 2]]) {
  await db.query("insert into assignments (application_id, reviewer_id, round) values ($1, $2, $3)", [app, reviewer, round]);
}
await db.query("insert into files (application_id, kind, storage_path) values ($1,'transcript','x/transcript/t.pdf'), ($1,'letter','x/letters/l.pdf')", [appA]);
await db.query("insert into upload_requests (application_id, kind, slot, entered_name, entered_email) values ($1,'letter',1,'Ms. Rivera','r@example.org')", [appA]);
await db.query("insert into recipients (display_name, published) values ('Public Person', true), ('Hidden Person', false)");
await db.query("insert into rubric_rows (cycle_id, track, key, label, options, max_points) values ($1,'academic','essay','Essay','[\"1\"]',5)", [cycle]);
await db.query("insert into uploaders (email, full_name) values ('c@example.org', 'Counselor')");
await db.query("insert into uploader_links (uploader_id, token_hash, expires_at) select id, 'h', now() + interval '1 day' from uploaders");

// Run SQL as a signed-in person (or as the public, with uid null).
async function as(uid, sql, params = []) {
  await db.exec(`set role ${uid ? "authenticated" : "anon"}; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false);`);
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
  }
}

let passed = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) passed++;
  else failures.push(`${name}${detail ? ` (${detail})` : ""}`);
}
async function denied(name, uid, sql, params) {
  try {
    const r = await as(uid, sql, params);
    check(name, (r.affectedRows ?? r.rows.length) === 0, `ran and changed ${r.affectedRows ?? r.rows.length} rows`);
  } catch {
    check(name, true);
  }
}
async function count(uid, sql, params) {
  return (await as(uid, sql, params)).rows.length;
}

// ---- Student
check("student sees only their own application", (await count(U.studentA, "select id from applications")) === 1);
await denied("student cannot create an application for someone else", U.studentA,
  "insert into applications (cycle_id, student_id, track) values ($1, $2, 'academic')", [cycle, U.studentB]);
await denied("student cannot mark their own application Ready for review", U.studentA,
  "update applications set status = 'ready_for_review' where id = $1", [appA]);
await denied("student cannot write the chair's problem note", U.studentA,
  "update applications set problem_message = 'x' where id = $1", [appA]);
await denied("student cannot move an application to another student", U.studentA,
  "update applications set student_id = $2 where id = $1", [appA, U.studentB]);
await as(U.studentA, "update applications set essay = 'my essay' where id = $1", [appA]);
check("student can edit their draft", (await db.query("select essay from applications where id = $1", [appA])).rows[0].essay === "my essay");
// ---- Résumé (migrations 0004 and 0005): a student may attach one to their own draft, never a letter
const ins = "insert into files (application_id, kind, storage_path, student_uploaded, uploaded_by_user) values ($1, $2, $3, true, $4)";
await as(U.studentA, ins, [appA, "resume", "x/resume/r.pdf", U.studentA]);
check("student can attach a résumé to their own draft", (await db.query("select count(*)::int as n from files where kind = 'resume'")).rows[0].n === 1);
check("student sees their own résumé", (await count(U.studentA, "select id from files where kind = 'resume'")) === 1);
check("another student cannot see that résumé", (await count(U.studentB, "select id from files where kind = 'resume'")) === 0);
await denied("student cannot attach a résumé to someone else's application", U.studentB, ins, [appA, "resume", "x/resume/r2.pdf", U.studentB]);
await denied("student cannot add a letter", U.studentA, ins, [appA, "letter", "x/letters/z.pdf", U.studentA]);
await denied("student cannot add a file claiming to be another student's upload", U.studentA, ins, [appA, "resume", "x/resume/r3.pdf", U.studentB]);

await as(U.studentA, "update applications set status = 'submitted' where id = $1", [appA]);
const submitted = (await db.query("select status, submitted_at from applications where id = $1", [appA])).rows[0];
check("student can submit, and the time is recorded", submitted.status === "submitted" && submitted.submitted_at !== null);
await denied("student cannot edit after submitting", U.studentA, "update applications set essay = 'changed' where id = $1", [appA]);
await denied("student cannot attach a résumé after submitting", U.studentA, ins, [appA, "resume", "x/resume/late.pdf", U.studentA]);
await db.query("delete from files where kind = 'resume'"); // keep the later "transcript only" check about the seeded files
await denied("student cannot make themselves chair", U.studentA, "update profiles set role = 'chair' where id = $1", [U.studentA]);
await denied("student cannot insert a chair profile", U.studentB, "insert into profiles (id, role) values ($1, 'chair')", ["00000000-0000-0000-0000-0000000000ee"]);
const sFiles = (await as(U.studentA, "select kind from files")).rows.map((r) => r.kind);
check("student sees their transcript but never a letter", sFiles.length === 1 && sFiles[0] === "transcript", sFiles.join(","));
check("student sees status of their own requests", (await count(U.studentA, "select id from upload_requests")) === 1);
check("another student sees none of those requests", (await count(U.studentB, "select id from upload_requests")) === 0);
check("student cannot read the rubric", (await count(U.studentA, "select id from rubric_rows")) === 0);
check("student cannot read uploaders", (await count(U.studentA, "select id from uploaders")) === 0);
check("student cannot read scores", (await count(U.studentA, "select id from scores")) === 0);

// ---- Reviewer
const r1 = (await as(U.rev1, "select id from applications")).rows.map((r) => r.id);
check("reviewer sees only assigned, Ready-for-review applications", r1.length === 1 && r1[0] === appC, `saw ${r1.length}`);
check("reviewer cannot open an assigned application that is not Ready yet", !r1.includes(appE));
check("reviewer can read the rubric", (await count(U.rev1, "select id from rubric_rows")) === 1);
check("reviewer cannot read letters of an unassigned application", (await count(U.rev1, "select id from files")) === 0);
await denied("reviewer cannot assign applications", U.rev1, "insert into assignments (application_id, reviewer_id, round) values ($1, $2, 1)", [appD, U.rev1]);
await denied("reviewer cannot mark an application Ready", U.rev1, "update applications set status = 'ready_for_review' where id = $1", [appE]);
await as(U.rev1, "insert into scores (application_id, reviewer_id, round, values, total) values ($1, $2, 1, '{\"essay\":\"4\"}', 4)", [appC, U.rev1]);
check("reviewer can score an assigned applicant", (await count(U.rev1, "select id from scores")) === 1);
await denied("reviewer cannot score an unassigned applicant", U.rev1,
  "insert into scores (application_id, reviewer_id, round, values) values ($1, $2, 1, '{}')", [appD, U.rev1]);
await denied("reviewer cannot score as someone else", U.rev1,
  "insert into scores (application_id, reviewer_id, round, values) values ($1, $2, 1, '{}')", [appC, U.rev2]);
check("second reviewer cannot see the first reviewer's score", (await count(U.rev2, "select id from scores")) === 0);
check("chair sees every score", (await count(U.chair, "select id from scores")) === 1);
await denied("reviewer cannot record a conflict on an applicant they were not assigned", U.rev1,
  "insert into conflicts (reviewer_id, application_id) values ($1, $2)", [U.rev1, appD]);
await as(U.rev1, "insert into conflicts (reviewer_id, application_id) values ($1, $2)", [U.rev1, appC]);
check("'I know this applicant' hides the packet", (await count(U.rev1, "select id from applications")) === 0);

// ---- Chair and administrator
check("chair sees every application", (await count(U.chair, "select id from applications")) === 5);
await as(U.chair, "update applications set status = 'ready_for_review' where id = $1", [appA]);
check("chair can mark an application Ready for review", (await db.query("select status from applications where id = $1", [appA])).rows[0].status === "ready_for_review");
check("chair sees uploaders", (await count(U.chair, "select id from uploaders")) === 1);
check("chair does not see upload link hashes", (await count(U.chair, "select id from uploader_links")) === 0);
check("administrator sees upload link hashes", (await count(U.admin, "select id from uploader_links")) === 1);
await as(U.chair, "insert into decisions (application_id, decision, decided_by, locked) values ($1, 'selected', $2, true)", [appA, U.chair]);
await denied("chair cannot change a locked decision", U.chair, "update decisions set decision = 'declined' where application_id = $1", [appA]);
await as(U.admin, "update decisions set locked = false where application_id = $1", [appA]);
check("administrator can reopen a locked decision", (await db.query("select locked from decisions where application_id = $1", [appA])).rows[0].locked === false);
await denied("chair cannot change roles", U.chair, "update profiles set role = 'administrator' where id = $1", [U.chair]);

// ---- Messages the chair writes in the portal
await as(U.chair, "insert into messages (sent_by, audience, subject, body, recipient_count) values ($1, 'applicants', 'Hello', 'Body', 3)", [U.chair]);
check("chair can read sent messages", (await count(U.chair, "select id from messages")) === 1);
check("student cannot read messages", (await count(U.studentA, "select id from messages")) === 0);
check("reviewer cannot read messages", (await count(U.rev1, "select id from messages")) === 0);
await denied("student cannot write a message record", U.studentA, "insert into messages (sent_by, audience, subject, body) values ($1, 'applicants', 'x', 'y')", [U.studentA]);

// ---- The public
check("the public sees only published recipients", (await count(null, "select id from recipients")) === 1);
check("the public sees no applications", (await count(null, "select id from applications")) === 0);
check("the public sees no files", (await count(null, "select id from files")) === 0);
check("the public can read cycle dates", (await count(null, "select id from cycles")) === 1);

// ---- Seed file parses and totals match the rubric
const seedDb = new PGlite();
await seedDb.exec(`create schema auth; create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;`);
await seedDb.exec(read("migrations/0001_core.sql"));
await seedDb.exec(read("seed.sql"));
const totals = Object.fromEntries((await seedDb.query("select track, sum(max_points) as t, count(*) as n from rubric_rows group by track")).rows.map((r) => [r.track, [Number(r.t), Number(r.n)]]));
check("seed: academic rubric is 7 rows and 32 points", totals.academic?.[0] === 32 && totals.academic?.[1] === 7, JSON.stringify(totals.academic));
check("seed: vocational rubric is 7 rows and 29 points", totals.vocational?.[0] === 29 && totals.vocational?.[1] === 7, JSON.stringify(totals.vocational));
const dl = (await seedDb.query("select to_char(deadline_at at time zone 'America/New_York', 'Dy YYYY-MM-DD HH24:MI') as d, to_char(fix_window_ends_at at time zone 'America/New_York', 'Dy YYYY-MM-DD') as f from cycles")).rows[0];
check("seed: deadline is Friday April 16, 2027, 11:59 p.m. Eastern", dl.d === "Fri 2027-04-16 23:59", dl.d);
check("seed: fix window ends Friday April 23, 2027", dl.f === "Fri 2027-04-23", dl.f);

console.log(`${passed} checks passed${failures.length ? `, ${failures.length} FAILED:` : "."}`);
for (const f of failures) console.log(`  FAILED: ${f}`);
process.exit(failures.length ? 1 : 0);
