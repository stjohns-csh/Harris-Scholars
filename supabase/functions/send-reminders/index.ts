// send-reminders: called once a day by the database schedule (never by a person's browser).
// For each counselor or recommender who still owes something, sends ONE batched reminder when one is due:
//   reminder 0: 7 days after we first emailed them; reminder 1: 14 days before the deadline; reminder 2: 3 days before.
// A reminder is due only if its date has arrived, it has not been sent, and it is later than the last email we sent that person.
// Stops when everything has arrived or the fix window has ended. Approved reminder wording; fresh private link each time.
// Same test guard as send-requests. Send {"dry_run": true} to see what would go out without sending anything.
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const RESEND_KEY = Deno.env.get('RESEND_API_KEY') ?? '';
// The chair is copied on every automated email. Set CHAIR_CC_EMAIL to change who; set it to "none" to turn the copy off.
const CHAIR_CC = ((Deno.env.get('CHAIR_CC_EMAIL') ?? Deno.env.get('CONTACT_EMAIL') ?? 'gideon@stjcsh.org').trim().toLowerCase()) === 'none' ? '' : (Deno.env.get('CHAIR_CC_EMAIL') ?? Deno.env.get('CONTACT_EMAIL') ?? 'gideon@stjcsh.org').trim().toLowerCase();
const CONTACT_EMAIL = Deno.env.get('CONTACT_EMAIL') ?? 'gideon@stjcsh.org';
const FROM = Deno.env.get('EMAIL_FROM') ?? 'Barbara C. Harris Scholars Program (test) <onboarding@resend.dev>';
const ALLOW_ALL = Deno.env.get('EMAIL_ALLOW_ALL') === 'yes';
const ALLOWED = (Deno.env.get('EMAIL_ALLOWED_RECIPIENTS') ?? 'gpollach@gmail.com')
  .split(',')
  .map((s) => s.trim().toLowerCase())
  .filter((s) => s !== '');
const DAY = 24 * 60 * 60 * 1000;

function trimSlash(s: string): string {
  let out = s;
  while (out.endsWith('/')) out = out.slice(0, -1);
  return out;
}
const SITE_URL = trimSlash(Deno.env.get('SITE_URL') ?? 'http://localhost:5173');

function clean(v: unknown, max = 120): string {
  if (typeof v !== 'string') return '';
  return v.split(String.fromCharCode(10)).join(' ').split(String.fromCharCode(13)).join(' ').trim().slice(0, max);
}
function day(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
}
function allowedRecipient(email: string): boolean {
  if (ALLOW_ALL) return true;
  const parts = email.split('@');
  const base = parts[0].split('+')[0] + '@' + parts[1];
  return ALLOWED.includes(email) || ALLOWED.includes(base);
}
function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).split('+').join('-').split('/').join('_').split('=').join('');
}
async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d)).map((x) => x.toString(16).padStart(2, '0')).join('');
}
async function sendMail(to: string, subject: string, text: string): Promise<'sent' | 'blocked' | 'error'> {
  if (!allowedRecipient(to)) return 'blocked';
  if (!RESEND_KEY) return 'error';
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + RESEND_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: FROM, to: [to], ...(CHAIR_CC && allowedRecipient(CHAIR_CC) && CHAIR_CC !== to.toLowerCase() ? { cc: [CHAIR_CC] } : {}), reply_to: CONTACT_EMAIL, subject, text }),
  });
  if (res.ok) return 'sent';
  const body = await res.json().catch(() => ({}));
  if (res.status === 403 && /testing emails/i.test(String(body?.message ?? ''))) return 'blocked';
  console.error('Resend refused a reminder, status ' + res.status);
  return 'error';
}
function reply(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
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
  const now = Date.now();

  const { data: waiting } = await admin
    .from('upload_requests')
    .select('id, application_id, kind, slot, uploader_id, created_at, last_sent_at')
    .in('state', ['waiting', 'problem'])
    .not('uploader_id', 'is', null)
    .not('last_sent_at', 'is', null);
  const rows = waiting ?? [];
  const appIds = Array.from(new Set(rows.map((r: { application_id: string }) => r.application_id)));
  if (appIds.length === 0) return reply({ ok: true, dry_run: dryRun, people: [] });

  const { data: apps } = await admin.from('applications').select('id, status, cycle_id, answers').in('id', appIds);
  const open = ['draft', 'submitted', 'needs_fix'];
  // deno-lint-ignore no-explicit-any
  const appById = new Map<string, any>((apps ?? []).filter((a: { status: string }) => open.includes(a.status)).map((a: { id: string }) => [a.id, a]));
  const cycleIds = Array.from(new Set(Array.from(appById.values()).map((a) => a.cycle_id)));
  const { data: cycles } = await admin.from('cycles').select('id, deadline_at, fix_window_ends_at').in('id', cycleIds);
  // deno-lint-ignore no-explicit-any
  const cycleById = new Map<string, any>((cycles ?? []).map((c: { id: string }) => [c.id, c]));

  // Group by person.
  // deno-lint-ignore no-explicit-any
  const byPerson = new Map<string, any[]>();
  for (const r of rows) {
    if (!appById.has(r.application_id)) continue;
    const list = byPerson.get(r.uploader_id) ?? [];
    list.push(r);
    byPerson.set(r.uploader_id, list);
  }

  const report: Record<string, unknown>[] = [];
  for (const [uploaderId, items] of byPerson) {
    const cycle = cycleById.get(appById.get(items[0].application_id).cycle_id);
    if (!cycle) continue;
    const deadline = new Date(cycle.deadline_at).getTime();
    if (now > new Date(cycle.fix_window_ends_at).getTime()) continue;

    const firstEmail = Math.min(...items.map((r) => new Date(r.created_at).getTime()));
    const lastEmail = Math.max(...items.map((r) => new Date(r.last_sent_at).getTime()));
    const times = [firstEmail + 7 * DAY, deadline - 14 * DAY, deadline - 3 * DAY];

    const { data: sentRows } = await admin.from('reminders_sent').select('milestone').eq('uploader_id', uploaderId);
    const sent = new Set((sentRows ?? []).map((s: { milestone: number }) => s.milestone));
    let due = -1;
    for (let i = 0; i < times.length; i++) {
      if (times[i] <= now && !sent.has(i) && times[i] > lastEmail) due = i;
    }
    // Milestones that have passed without a send (for example, the person was emailed after them) are marked so they never fire late.
    const passed = times.map((t, i) => (t <= now && !sent.has(i) && i !== due ? i : -1)).filter((i) => i >= 0);

    if (due < 0) {
      if (!dryRun && passed.length > 0) await admin.from('reminders_sent').upsert(passed.map((m) => ({ uploader_id: uploaderId, milestone: m })), { onConflict: 'uploader_id,milestone', ignoreDuplicates: true });
      continue;
    }

    const { data: uploader } = await admin.from('uploaders').select('email, full_name').eq('id', uploaderId).maybeSingle();
    if (!uploader?.email) continue;
    const email = String(uploader.email).toLowerCase();

    const lines = items.map((r) => {
      const answers = (appById.get(r.application_id).answers ?? {}) as Record<string, unknown>;
      const student = (clean(answers.firstName, 60) + ' ' + clean(answers.lastName, 60)).trim() || 'A student';
      return '- ' + student + ': ' + (r.kind === 'letter' ? 'recommendation letter' : 'transcript');
    });
    const entry = { milestone: due, items: items.length, would_email_allowed: allowedRecipient(email) };
    if (dryRun) {
      report.push({ ...entry, dry_run: true });
      continue;
    }
    if (!allowedRecipient(email)) {
      report.push({ ...entry, result: 'not_sent_test_mode' });
      continue;
    }

    const token = newToken();
    const hash = await sha256Hex(token);
    const { error: linkError } = await admin.from('uploader_links').insert({ uploader_id: uploaderId, token_hash: hash, expires_at: cycle.fix_window_ends_at });
    if (linkError) {
      report.push({ ...entry, result: 'error' });
      continue;
    }
    const name = clean(uploader.full_name, 120) || clean(items[0].entered_name, 120) || 'there';
    const text = [
      'Dear ' + name + ',',
      '',
      'A friendly reminder: ' + items.length + (items.length === 1 ? ' item is' : ' items are') + ' still waiting from you for the Barbara C. Harris Scholarship:',
      '',
      ...lines,
      '',
      'Your link: ' + SITE_URL + '/send/' + token,
      '',
      'The deadline is ' + day(cycle.deadline_at) + '.',
      '',
      'Questions? Reply to this email or write to ' + CONTACT_EMAIL + '.',
      '',
      'With thanks,',
      'The Barbara C. Harris Scholars Program Committee',
      'Episcopal Diocese of Long Island',
    ].join(String.fromCharCode(10));
    const outcome = await sendMail(email, 'A reminder about the Barbara C. Harris Scholarship', text);
    if (outcome !== 'sent') {
      await admin.from('uploader_links').delete().eq('token_hash', hash);
      report.push({ ...entry, result: outcome === 'blocked' ? 'not_sent_test_mode' : 'error' });
      continue;
    }
    await admin.from('upload_requests').update({ last_sent_at: new Date().toISOString() }).in('id', items.map((r) => r.id));
    await admin.from('reminders_sent').upsert([due, ...passed].map((m) => ({ uploader_id: uploaderId, milestone: m })), { onConflict: 'uploader_id,milestone', ignoreDuplicates: true });
    await admin.from('activity_log').insert(items.map((r) => ({ action: 'reminder_sent', application_id: r.application_id, detail: { kind: r.kind, slot: r.slot, milestone: due } })));
    report.push({ ...entry, result: 'sent' });
  }
  return reply({ ok: true, dry_run: dryRun, people: report });
});
