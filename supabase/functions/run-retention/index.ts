// run-retention: called once an hour by the database schedule (never by a person's browser).
// 1. Files a deletion request for any closed, exported cycle whose retention period has ended (it still waits 24 hours).
// 2. Emails the chair about every new request, with the time it will run and where to cancel it.
// 3. Carries out requests whose 24 hours are over and that were not cancelled:
//      files are removed from private storage FIRST, then the database cleanup runs (the database refuses early or cancelled requests),
//      then, if asked, the student's sign-in is deleted.
// Nothing destructive happens unless the setting RETENTION_EXECUTE is "yes". Without it this function only files and announces requests.
// Send {"dry_run": true} to see what is due without changing anything.
// Same test guard on email as the other functions.
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const RESEND_KEY = Deno.env.get('RESEND_API_KEY') ?? '';
const CONTACT_EMAIL = Deno.env.get('CONTACT_EMAIL') ?? 'gideon@stjcsh.org';
const CHAIR_TO = (Deno.env.get('CHAIR_CC_EMAIL') ?? CONTACT_EMAIL).trim().toLowerCase();
const FROM = Deno.env.get('EMAIL_FROM') ?? 'Barbara C. Harris Scholars Program (test) <onboarding@resend.dev>';
const ALLOW_ALL = Deno.env.get('EMAIL_ALLOW_ALL') === 'yes';
const ALLOWED = (Deno.env.get('EMAIL_ALLOWED_RECIPIENTS') ?? 'gpollach@gmail.com')
  .split(',')
  .map((s) => s.trim().toLowerCase())
  .filter((s) => s !== '');
const EXECUTE = Deno.env.get('RETENTION_EXECUTE') === 'yes';
const BUCKET = 'application-files';
const FOLDERS = ['transcript', 'resume', 'letters', 'scans', 'other'];
const WEEK = 7 * 24 * 60 * 60 * 1000;

function trimSlash(s: string): string {
  let out = s;
  while (out.endsWith('/')) out = out.slice(0, -1);
  return out;
}
const SITE_URL = trimSlash(Deno.env.get('SITE_URL') ?? 'http://localhost:5173');

function allowedRecipient(email: string): boolean {
  if (ALLOW_ALL) return true;
  const parts = email.split('@');
  if (parts.length !== 2) return false;
  const base = parts[0].split('+')[0] + '@' + parts[1];
  return ALLOWED.includes(email) || ALLOWED.includes(base);
}
function moment(iso: string): string {
  return new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}
async function sendMail(to: string, subject: string, text: string): Promise<'sent' | 'blocked' | 'error'> {
  if (!allowedRecipient(to)) return 'blocked';
  if (!RESEND_KEY) return 'error';
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + RESEND_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: FROM, to: [to], reply_to: CONTACT_EMAIL, subject, text }),
  });
  if (res.ok) return 'sent';
  const body = await res.json().catch(() => ({}));
  if (res.status === 403 && /testing emails/i.test(String(body?.message ?? ''))) return 'blocked';
  console.error('Resend refused a retention notice, status ' + res.status);
  return 'error';
}
function reply(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

// deno-lint-ignore no-explicit-any
type Admin = any;
interface DeletionReq {
  id: string;
  scope: 'cycle' | 'applicant';
  cycle_id: string | null;
  application_id: string | null;
  applicant_label: string | null;
  delete_account: boolean;
  source: string;
  execute_after: string;
  notified_at: string | null;
}

/** Removes every file stored for one application, then checks that nothing is left. Returns an error message or null. */
async function removeAppFiles(admin: Admin, appId: string): Promise<string | null> {
  const paths = new Set<string>();
  const { data: rows, error: rowErr } = await admin.from('files').select('storage_path').eq('application_id', appId);
  if (rowErr) return 'could not read the file list';
  for (const r of (rows ?? []) as { storage_path: string }[]) paths.add(r.storage_path);
  for (const folder of FOLDERS) {
    const { data: listed, error } = await admin.storage.from(BUCKET).list(appId + '/' + folder, { limit: 1000 });
    if (error) return 'could not list a storage folder';
    for (const item of listed ?? []) if (item.name) paths.add(appId + '/' + folder + '/' + item.name);
  }
  const all = Array.from(paths);
  for (let i = 0; i < all.length; i += 100) {
    const { error } = await admin.storage.from(BUCKET).remove(all.slice(i, i + 100));
    if (error) return 'could not remove files from storage';
  }
  for (const folder of FOLDERS) {
    const { data: left, error } = await admin.storage.from(BUCKET).list(appId + '/' + folder, { limit: 1 });
    if (error) return 'could not check storage afterwards';
    if ((left ?? []).some((x: { name?: string }) => x.name)) return 'some files were still in storage afterwards';
  }
  return null;
}

async function applicationIds(admin: Admin, d: DeletionReq): Promise<string[]> {
  if (d.scope === 'applicant') return d.application_id ? [d.application_id] : [];
  const { data } = await admin.from('applications').select('id').eq('cycle_id', d.cycle_id);
  return ((data ?? []) as { id: string }[]).map((r) => r.id);
}

async function describe(admin: Admin, d: DeletionReq): Promise<string> {
  if (d.scope === 'applicant') return d.applicant_label ?? 'one applicant';
  const { data } = await admin.from('cycles').select('year').eq('id', d.cycle_id).maybeSingle();
  return 'the ' + String((data as { year?: number } | null)?.year ?? '') + ' cycle';
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return reply({ ok: false }, 405);
  const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

  // Only the database schedule knows this password.
  const given = req.headers.get('x-cron-token') ?? '';
  const { data: setting } = await admin.from('cron_settings').select('value').eq('key', 'reminder_token').maybeSingle();
  if (!setting || given === '' || given !== setting.value) return reply({ ok: false }, 401);

  let input: Record<string, unknown> = {};
  try {
    input = await req.json();
  } catch {
    input = {};
  }
  const dryRun = input.dry_run === true;
  const summary: Record<string, unknown> = { ok: true, dry_run: dryRun, execute_enabled: EXECUTE };

  // 1. File requests for cycles past their retention period.
  if (!dryRun) {
    const { data: filed, error } = await admin.rpc('schedule_due_purges');
    if (error) console.error('schedule_due_purges failed');
    const rows = (filed ?? []) as { cycle_id: string; year: number; outcome: string }[];
    summary.scheduled = rows.filter((r) => r.outcome === 'scheduled').map((r) => r.year);
    // A cycle past retention with no recorded export: remind the chair at most once a week.
    for (const r of rows.filter((x) => x.outcome === 'needs_export')) {
      const { data: c } = await admin.from('cycles').select('overdue_notice_at').eq('id', r.cycle_id).maybeSingle();
      const last = (c as { overdue_notice_at?: string | null } | null)?.overdue_notice_at;
      if (last && Date.now() - new Date(last).getTime() < WEEK) continue;
      const result = await sendMail(
        CHAIR_TO,
        'The ' + r.year + ' Harris Scholars records are past their retention date',
        'The retention period for the ' + r.year + ' cycle has ended, but the export has not been recorded, so nothing has been deleted.\n\n' +
          'Please save the spreadsheets and packets, then record the export here:\n' + SITE_URL + '/chair/records\n\n' +
          'Once that is done, the cleanup is filed automatically and waits 24 hours before it runs. You can cancel it during that time.',
      );
      if (result === 'sent') await admin.from('cycles').update({ overdue_notice_at: new Date().toISOString() }).eq('id', r.cycle_id);
    }
  }

  // 2. Tell the chair about each request, once.
  const { data: fresh } = await admin
    .from('deletion_requests')
    .select('id, scope, cycle_id, application_id, applicant_label, delete_account, source, execute_after, notified_at')
    .is('notified_at', null)
    .is('cancelled_at', null)
    .is('executed_at', null);
  const toTell = (fresh ?? []) as DeletionReq[];
  summary.announced = 0;
  if (!dryRun) {
    for (const d of toTell) {
      const what = await describe(admin, d);
      const who = d.source === 'schedule' ? 'The retention period ended, so the system filed this request.' : 'A deletion was requested in the portal.';
      const result = await sendMail(
        CHAIR_TO,
        'Deletion scheduled: ' + what,
        who + '\n\nWhat: personal data for ' + what + '.\nWhen: it will run after ' + moment(d.execute_after) + '.\n\n' +
          'Until then you can cancel it, and nothing is lost:\n' + SITE_URL + '/chair/records\n\n' +
          (EXECUTE ? '' : 'Note: automatic deletion is switched off on the server, so it will not run until that is turned on.\n'),
      );
      if (result === 'sent') {
        await admin.from('deletion_requests').update({ notified_at: new Date().toISOString() }).eq('id', d.id);
        summary.announced = (summary.announced as number) + 1;
      }
    }
  }

  // 3. Carry out what is due.
  const { data: dueRows } = await admin.rpc('due_deletions');
  const due = (dueRows ?? []) as DeletionReq[];
  summary.due = due.map((d) => ({ id: d.id, scope: d.scope, label: d.applicant_label }));
  if (dryRun || !EXECUTE) return reply({ ...summary, carried_out: [] });

  const carried: string[] = [];
  for (const d of due) {
    // Look once more, right before touching anything: it may have been cancelled a moment ago.
    const { data: now } = await admin.from('deletion_requests').select('cancelled_at, executed_at, execute_after').eq('id', d.id).maybeSingle();
    const n = now as { cancelled_at: string | null; executed_at: string | null; execute_after: string } | null;
    if (!n || n.cancelled_at || n.executed_at || new Date(n.execute_after).getTime() > Date.now()) continue;
    try {
      const ids = await applicationIds(admin, d);
      for (const id of ids) {
        const problem = await removeAppFiles(admin, id);
        if (problem) throw new Error(problem);
      }
      const rpc = d.scope === 'cycle' ? 'purge_cycle' : 'purge_applicant';
      const { data: out, error } = await admin.rpc(rpc, { p_request: d.id });
      if (error) throw new Error('the database cleanup was refused');
      const result = (out ?? {}) as { student_accounts_to_delete?: string[]; student_account_to_delete?: string | null };
      const accounts = result.student_accounts_to_delete ?? (result.student_account_to_delete ? [result.student_account_to_delete] : []);
      let accountsFailed = 0;
      for (const uid of accounts) {
        const { error: delErr } = await admin.auth.admin.deleteUser(uid);
        if (delErr) accountsFailed += 1;
      }
      carried.push(d.id);
      const what = await describe(admin, d);
      await sendMail(
        CHAIR_TO,
        'Deletion finished: ' + what,
        'The scheduled deletion for ' + what + ' has been carried out.\n' +
          (accounts.length ? 'Student sign-ins removed: ' + (accounts.length - accountsFailed) + (accountsFailed ? ' (' + accountsFailed + ' could not be removed and need a look)' : '') + '.\n' : ''),
      );
    } catch (e) {
      const message = e instanceof Error ? e.message : 'unknown problem';
      console.error('A deletion failed: ' + message);
      const { data: row } = await admin.from('deletion_requests').select('attempts').eq('id', d.id).maybeSingle();
      await admin
        .from('deletion_requests')
        .update({ attempts: ((row as { attempts?: number } | null)?.attempts ?? 0) + 1, last_error: message })
        .eq('id', d.id);
    }
  }
  return reply({ ...summary, carried_out: carried });
});
