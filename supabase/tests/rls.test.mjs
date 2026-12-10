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
  create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
  create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin;
  grant usage on schema public, auth to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
`);
await db.exec(read("migrations/0001_core.sql"));
await db.exec(read("migrations/0004_resume_kind.sql"));
await db.exec(read("migrations/0005_student_resume.sql"));
await db.exec(read("migrations/0008_messages.sql"));
await db.exec(read("migrations/0009_retention.sql"));
await db.exec(read("migrations/0011_staff_invites.sql"));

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


// ---- Closing a cycle, saving the records, and deleting personal data (0009)
async function ownerThrows(name, sql, params) {
  try {
    await db.query(sql, params);
    check(name, false, "it ran");
  } catch {
    check(name, true);
  }
}
const cyc2 = (await db.query(`insert into cycles (year, deadline_at, fix_window_ends_at, is_open)
  values (2098, now() - interval '60 days', now() - interval '53 days', false) returning id`)).rows[0].id;
async function addApp2(studentId, source = "portal") {
  return (await db.query(
    `insert into applications (cycle_id, student_id, source, track, status, answers, essay, guardian_email, pledge_name)
     values ($1, $2, $3, 'academic', 'ready_for_review', '{"firstName":"Ann"}', 'my essay', 'parent@example.org', 'Ann Test') returning id`,
    [cyc2, studentId, source],
  )).rows[0].id;
}
const rApp1 = await addApp2(U.studentA);
const rApp2 = await addApp2(null, "mailed");
const purgeUp = (await db.query("insert into uploaders (email, full_name) values ('purge@example.org', 'Purge Me') returning id")).rows[0].id;
const keepUp = (await db.query("insert into uploaders (email, full_name) values ('keep@example.org', 'Keep Me') returning id")).rows[0].id;
await db.query("insert into upload_requests (application_id, kind, slot, uploader_id, state) values ($1,'letter',1,$2,'uploaded')", [rApp1, purgeUp]);
await db.query("insert into upload_requests (application_id, kind, slot, uploader_id, state) values ($1,'letter',2,$2,'uploaded')", [appA, keepUp]);
await db.query("insert into files (application_id, kind, storage_path, uploaded_by_uploader) values ($1,'letter','p/letters/l.pdf',$2)", [rApp1, purgeUp]);
await db.query("insert into scores (application_id, reviewer_id, round, values, comment, total) values ($1,$2,1,'{\"essay\":\"4\"}','mentions her hometown',4)", [rApp1, U.rev1]);
await db.query("insert into decisions (application_id, decision, decided_by) values ($1,'selected',$2)", [rApp1, U.chair]);
await db.query("insert into rankings (cycle_id, track, round, reviewer_id, application_id, position) values ($1,'academic',1,$2,$3,1)", [cyc2, U.rev1, rApp1]);
await db.query("insert into recipients (cycle_id, display_name, published) values ($1,'Past Winner', true)", [cyc2]);
await db.query("insert into messages (sent_by, audience, application_id, subject, body) values ($1,'applicant',$2,'Hi Ann','Dear Ann')", [U.chair, rApp2]);
await db.query("insert into activity_log (action, application_id, detail) values ('edited', $1, '{\"note\":\"Ann\"}')", [rApp1]);

await denied("a student cannot close a cycle", U.studentA, "select close_cycle($1, 12, false)", [cyc2]);
await denied("a reviewer cannot close a cycle", U.rev1, "select close_cycle($1, 12, false)", [cyc2]);
await denied("the chair must choose a sensible retention period", U.chair, "select close_cycle($1, 0, false)", [cyc2]);
await as(U.chair, "select close_cycle($1, 12, true)", [cyc2]);
check("the chair can close a cycle", (await db.query("select closed_at is not null as c, retention_months as m, is_open from cycles where id = $1", [cyc2])).rows[0].c === true);
await denied("a closed cycle: the chair cannot edit an application", U.chair, "update applications set essay = 'x' where id = $1", [rApp1]);
await denied("a closed cycle: a reviewer cannot change a score", U.rev1, "update scores set total = 5 where application_id = $1", [rApp1]);
await denied("a closed cycle: the chair cannot change a decision", U.chair, "update decisions set decision = 'declined' where application_id = $1", [rApp1]);
await denied("a closed cycle: the recipient list is frozen", U.chair, "insert into recipients (cycle_id, display_name) values ($1, 'Late Addition')", [cyc2]);
await denied("a closed cycle: no new files", U.chair, "insert into files (application_id, kind, storage_path) values ($1,'other','p/other/x.pdf')", [rApp1]);
check("a closed cycle is still readable by the chair", (await count(U.chair, "select id from applications where cycle_id = $1", [cyc2])) === 2);
await db.query("update applications set essay = essay where id = $1", [rApp1]);
check("server functions can still write to a closed cycle", true);
check("an open cycle is not locked", (await as(U.chair, "update applications set essay = 'still editable' where id = $1", [appA])).affectedRows === 1);

await denied("cannot delete a cycle before the export is recorded", U.chair, "select request_cycle_deletion($1, 'DELETE 2098', false)", [cyc2]);
await denied("a student cannot record an export", U.studentA, "select record_cycle_export($1)", [cyc2]);
await as(U.chair, "select record_cycle_export($1)", [cyc2]);
check("the chair can record the export", (await db.query("select exported_at is not null as e from cycles where id = $1", [cyc2])).rows[0].e === true);
await denied("the confirmation words must match", U.chair, "select request_cycle_deletion($1, 'delete', false)", [cyc2]);
await denied("a student cannot request a deletion", U.studentA, "select request_cycle_deletion($1, 'DELETE 2098', false)", [cyc2]);
const req1 = (await as(U.chair, "select request_cycle_deletion($1, 'DELETE 2098', true) as id", [cyc2])).rows[0].id;
const wait = (await db.query("select extract(epoch from execute_after - requested_at) as s from deletion_requests where id = $1", [req1])).rows[0].s;
check("a deletion waits exactly 24 hours", Number(wait) === 86400, String(wait));
await denied("only one deletion can be waiting for a cycle", U.chair, "select request_cycle_deletion($1, 'DELETE 2098', false)", [cyc2]);
await ownerThrows("the cleanup refuses to run inside the 24 hours", "select purge_cycle($1)", [req1]);
await denied("the chair cannot run the cleanup herself", U.chair, "select purge_cycle($1)", [req1]);
await denied("a student cannot run the cleanup", U.studentA, "select purge_cycle($1)", [req1]);
check("the chair can see deletion requests", (await count(U.chair, "select id from deletion_requests")) === 1);
check("a student cannot see deletion requests", (await count(U.studentA, "select id from deletion_requests")) === 0);
await denied("a reviewer cannot cancel a deletion", U.rev1, "select cancel_deletion($1)", [req1]);
await denied("cannot reopen while a deletion is waiting", U.chair, "select reopen_cycle($1)", [cyc2]);
await as(U.chair, "select cancel_deletion($1)", [req1]);
check("the chair can cancel a deletion", (await db.query("select cancelled_at is not null as c from deletion_requests where id = $1", [req1])).rows[0].c === true);
await db.query("update deletion_requests set execute_after = now() - interval '1 minute' where id = $1", [req1]);
await ownerThrows("a cancelled deletion never runs, even when its time has passed", "select purge_cycle($1)", [req1]);
check("a cancelled deletion is not listed as due", (await db.query("select id from due_deletions()")).rows.length === 0);
await as(U.chair, "select reopen_cycle($1)", [cyc2]);
check("the chair can reopen a cycle", (await db.query("select closed_at is null as o from cycles where id = $1", [cyc2])).rows[0].o === true);
check("after reopening, the chair can edit again", (await as(U.chair, "update applications set essay = 'my essay' where id = $1", [rApp1])).affectedRows === 1);
await as(U.chair, "select close_cycle($1, 12, true)", [cyc2]);
await denied("reopening clears the export, so a deletion needs a fresh export", U.chair, "select request_cycle_deletion($1, 'DELETE 2098', false)", [cyc2]);
await as(U.chair, "select record_cycle_export($1)", [cyc2]);

const req2 = (await as(U.chair, "select request_cycle_deletion($1, 'DELETE 2098', true) as id", [cyc2])).rows[0].id;
check("the schedule does not file a second request while one is waiting", (await db.query("select * from schedule_due_purges()")).rows.length === 0);
await db.query("update deletion_requests set execute_after = now() - interval '1 minute' where id = $1", [req2]);
check("a deletion is listed as due once its 24 hours have passed", (await db.query("select id from due_deletions()")).rows.some((r) => r.id === req2));
const out = (await db.query("select purge_cycle($1) as r", [req2])).rows[0].r;
const afterA = (await db.query("select * from applications where id = $1", [rApp1])).rows[0];
check("cleanup blanks the answers", JSON.stringify(afterA.answers) === "{}");
check("cleanup removes the essay, pledge name and parent email", afterA.essay === null && afterA.pledge_name === null && afterA.guardian_email === null);
check("cleanup unlinks the student", afterA.student_id === null && afterA.purged_at !== null);
check("cleanup keeps the track, status and number", afterA.track === "academic" && afterA.status === "ready_for_review" && afterA.applicant_number > 0);
check("cleanup removes files and letter requests", Number((await db.query("select count(*) as n from files where application_id = any($1)", [[rApp1, rApp2]])).rows[0].n) === 0
  && Number((await db.query("select count(*) as n from upload_requests where application_id = any($1)", [[rApp1, rApp2]])).rows[0].n) === 0);
const sc = (await db.query("select total, comment, values from scores where application_id = $1", [rApp1])).rows[0];
check("cleanup keeps scores but removes the reviewer's comment", Number(sc.total) === 4 && sc.comment === null && sc.values.essay === "4");
check("cleanup keeps the decision and the ranking", (await db.query("select 1 from decisions where application_id = $1", [rApp1])).rows.length === 1
  && (await db.query("select 1 from rankings where application_id = $1", [rApp1])).rows.length === 1);
check("cleanup keeps the recipients list", (await db.query("select 1 from recipients where cycle_id = $1", [cyc2])).rows.length === 1);
check("cleanup removes messages about the applicant", (await db.query("select 1 from messages where application_id = $1", [rApp2])).rows.length === 0);
check("cleanup scrubs the activity log detail", JSON.stringify((await db.query("select detail from activity_log where application_id = $1", [rApp1])).rows[0].detail) === "{}");
check("cleanup removes counselors who have nothing else pending", (await db.query("select 1 from uploaders where id = $1", [purgeUp])).rows.length === 0);
check("cleanup keeps counselors still needed elsewhere", (await db.query("select 1 from uploaders where id = $1", [keepUp])).rows.length === 1);
check("cleanup keeps a sign-in that still has an application in another cycle", Array.isArray(out.student_accounts_to_delete) && out.student_accounts_to_delete.length === 0, JSON.stringify(out));
check("the cycle is marked cleaned up", (await db.query("select purged_at is not null as p from cycles where id = $1", [cyc2])).rows[0].p === true);
check("the request is marked done", (await db.query("select executed_at is not null as e, reason from deletion_requests where id = $1", [req2])).rows[0].e === true);
await ownerThrows("a finished cleanup cannot run twice", "select purge_cycle($1)", [req2]);
await denied("a cleaned-up cycle cannot be reopened", U.chair, "select reopen_cycle($1)", [cyc2]);

// A cycle past its retention period gets a request filed for it, which still waits 24 hours.
const cyc3 = (await db.query(`insert into cycles (year, deadline_at, fix_window_ends_at, is_open, closed_at, retention_months, exported_at)
  values (2097, now() - interval '900 days', now() - interval '893 days', false, now() - interval '800 days', 12, now() - interval '790 days') returning id`)).rows[0].id;
const cyc4 = (await db.query(`insert into cycles (year, deadline_at, fix_window_ends_at, is_open, closed_at, retention_months)
  values (2096, now() - interval '900 days', now() - interval '893 days', false, now() - interval '800 days', 12) returning id`)).rows[0].id;
const due = (await db.query("select * from schedule_due_purges()")).rows;
check("a cycle past retention gets a deletion filed", due.some((d) => d.cycle_id === cyc3 && d.outcome === "scheduled"));
check("a cycle past retention with no export is flagged, not deleted", due.some((d) => d.cycle_id === cyc4 && d.outcome === "needs_export"));
const sched = (await db.query("select source, execute_after > now() + interval '23 hours' as waits from deletion_requests where cycle_id = $1", [cyc3])).rows[0];
check("the scheduled request waits 24 hours too", sched.source === "schedule" && sched.waits === true);
check("running the schedule again files nothing new", (await db.query("select * from schedule_due_purges()")).rows.every((d) => d.outcome === "needs_export"));

// One applicant, removed completely.
const numA = (await db.query("select applicant_number as n from applications where id = $1", [appA])).rows[0].n;
const label = "DELETE Applicant #" + String(numA).padStart(4, "0");
await denied("an applicant deletion needs the exact confirmation words", U.chair, "select request_applicant_deletion($1, 'DELETE', true, null)", [appA]);
await denied("a student cannot ask for an applicant to be deleted", U.studentA, "select request_applicant_deletion($1, $2, true, null)", [appA, label]);
const req3 = (await as(U.chair, "select request_applicant_deletion($1, $2, true, 'Family asked') as id", [appA, label])).rows[0].id;
await ownerThrows("an applicant deletion refuses to run inside 24 hours", "select purge_applicant($1)", [req3]);
await db.query("update deletion_requests set execute_after = now() - interval '1 minute' where id = $1", [req3]);
const out3 = (await db.query("select purge_applicant($1) as r", [req3])).rows[0].r;
check("the applicant is gone", (await db.query("select 1 from applications where id = $1", [appA])).rows.length === 0);
check("their files and requests went with them", (await db.query("select 1 from files where application_id = $1", [appA])).rows.length === 0
  && (await db.query("select 1 from upload_requests where application_id = $1", [appA])).rows.length === 0);
check("a counselor only they needed is removed too", (await db.query("select 1 from uploaders where id = $1", [keepUp])).rows.length === 0);
check("the sign-in is flagged for deletion when asked", out3.student_account_to_delete === U.studentA, JSON.stringify(out3));
check("the request keeps no name or reason", (await db.query("select reason, applicant_label from deletion_requests where id = $1", [req3])).rows[0].reason === null);


// ---- Approved reviewers (0011)
const inv = { rev: "00000000-0000-0000-0000-0000000000e1", spoof: "00000000-0000-0000-0000-0000000000e2", unconf: "00000000-0000-0000-0000-0000000000e3", late: "00000000-0000-0000-0000-0000000000e4" };
await db.query("insert into staff_invites (email, role, full_name) values ('newreviewer@example.org', 'reviewer', 'New Reviewer')");
await db.query("insert into auth.users (id, email, email_confirmed_at) values ($1,'NewReviewer@Example.org', now()), ($2,'someone@example.org', now()), ($3,'newreviewer@example.org', null), ($4,'late@example.org', now())", [inv.rev, inv.spoof, inv.unconf, inv.late]);
await as(inv.rev, "insert into profiles (id, role, email) values ($1, 'student', 'whatever@example.org')", [inv.rev]);
const pr = (await db.query("select role, full_name, email from profiles where id = $1", [inv.rev])).rows[0];
check("an approved email becomes a reviewer on first sign-in", pr.role === "reviewer" && pr.full_name === "New Reviewer" && pr.email === "newreviewer@example.org", JSON.stringify(pr));
await as(inv.spoof, "insert into profiles (id, role, email) values ($1, 'student', 'newreviewer@example.org')", [inv.spoof]);
check("typing an approved address into a profile does nothing", (await db.query("select role from profiles where id = $1", [inv.spoof])).rows[0].role === "student");
await as(inv.unconf, "insert into profiles (id, role, email) values ($1, 'student', 'newreviewer@example.org')", [inv.unconf]);
check("an unconfirmed email is not promoted", (await db.query("select role from profiles where id = $1", [inv.unconf])).rows[0].role === "student");
await denied("a student still cannot claim the reviewer role for themselves", inv.spoof, "update profiles set role = 'reviewer' where id = $1", [inv.spoof]);
await db.query("insert into profiles (id, role) values ($1, 'student')", [inv.late]);
await db.query("insert into staff_invites (email, role, full_name) values ('late@example.org', 'reviewer', 'Late Reviewer')");
check("a profile made before the list was set stays a student until the list is applied", (await db.query("select role from profiles where id = $1", [inv.late])).rows[0].role === "student");
check("applying the list promotes existing sign-ins", Number((await db.query("select apply_staff_invites() as n")).rows[0].n) === 1);
check("the existing sign-in is now a reviewer", (await db.query("select role from profiles where id = $1", [inv.late])).rows[0].role === "reviewer");
check("applying the list twice changes nothing more", Number((await db.query("select apply_staff_invites() as n")).rows[0].n) === 0);
check("the chair can read the invite list", (await count(U.chair, "select email from staff_invites")) === 2);
check("a student cannot read the invite list", (await count(U.studentA, "select email from staff_invites")) === 0);
await denied("the chair cannot edit the invite list", U.chair, "insert into staff_invites (email, role) values ('x@example.org', 'chair')");
await denied("a student cannot add themselves to the invite list", U.studentA, "insert into staff_invites (email, role) values ('x@example.org', 'administrator')");
check("an administrator can edit the invite list", (await as(U.admin, "insert into staff_invites (email, role) values ('y@example.org', 'reviewer')")).affectedRows === 1);

console.log(`${passed} checks passed${failures.length ? `, ${failures.length} FAILED:` : "."}`);
for (const f of failures) console.log(`  FAILED: ${f}`);
process.exit(failures.length ? 1 : 0);
