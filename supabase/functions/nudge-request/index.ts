// nudge-request: a signed-in student asks us to send a reminder to a counselor or recommender whose item is still waiting.
// Allowed at most once a week per person (counting every email we sent them). The student never sees an address.
// Uses the approved reminder wording, with a fresh private link. Same test guard as send-requests.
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
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function trimSlash(s: string): string {
  let out = s;
  while (out.endsWith('/')) out = out.slice(0, -1);
  return out;
}
const SITE_URL = trimSlash(Deno.env.get('SITE_URL') ?? 'http://localhost:5173');

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function reply(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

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

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply({ ok: false }, 405);

  const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
  const jwt = (req.headers.get('Authorization') ?? '').replace('Bearer ', '').replace('bearer ', '');
  const { data: who, error: whoError } = await admin.auth.getUser(jwt);
  if (whoError || !who?.user) return reply({ ok: false, problem: 'Please sign in again.' }, 401);
  const userId = who.user.id;

  let input: Record<string, unknown> = {};
  try {
    input = await req.json();
  } catch {
    return reply({ ok: false, problem: 'That request was not understood.' }, 400);
  }
  const applicationId = typeof input.application_id === 'string' ? input.application_id : '';
  const kind = input.kind === 'letter' ? 'letter' : input.kind === 'transcript' ? 'transcript' : '';
  const slot = Number(input.slot);
  if (!kind || (slot !== 1 && slot !== 2)) return reply({ ok: false, problem: 'That request was not understood.' }, 400);

  const { data: app } = await admin.from('applications').select('id, student_id, status, cycle_id').eq('id', applicationId).maybeSingle();
  if (!app || app.student_id !== userId) return reply({ ok: false, problem: 'We could not find that application.' }, 404);
  if (!['draft', 'submitted', 'needs_fix'].includes(app.status)) return reply({ ok: true, status: 'closed' });

  const { data: cycle } = await admin.from('cycles').select('deadline_at, fix_window_ends_at').eq('id', app.cycle_id).single();
  if (!cycle || new Date(cycle.fix_window_ends_at).getTime() <= Date.now()) return reply({ ok: true, status: 'closed' });

  const { data: request } = await admin
    .from('upload_requests')
    .select('id, state, uploader_id, entered_name, last_sent_at')
    .eq('application_id', app.id)
    .eq('kind', kind)
    .eq('slot', slot)
    .maybeSingle();
  if (!request || !request.uploader_id) return reply({ ok: true, status: 'not_emailed_yet' });
  if (request.state === 'uploaded') return reply({ ok: true, status: 'received' });
  if (!request.last_sent_at) return reply({ ok: true, status: 'not_emailed_yet' });

  // Everything this person is still waiting to send (possibly for several students).
  const { data: waiting } = await admin
    .from('upload_requests')
    .select('id, application_id, kind, slot, state, last_sent_at')
    .eq('uploader_id', request.uploader_id)
    .in('state', ['waiting', 'problem']);
  const all = waiting ?? [];

  // At most one email a week per person, counting every email we sent them.
  const { data: recent } = await admin.from('upload_requests').select('last_sent_at').eq('uploader_id', request.uploader_id).not('last_sent_at', 'is', null);
  let latest = 0;
  for (const r of recent ?? []) latest = Math.max(latest, new Date(r.last_sent_at).getTime());
  if (latest + WEEK_MS > Date.now()) return reply({ ok: true, status: 'too_soon', next_date: new Date(latest + WEEK_MS).toISOString() });

  const { data: uploader } = await admin.from('uploaders').select('email, full_name').eq('id', request.uploader_id).maybeSingle();
  if (!uploader?.email) return reply({ ok: false, problem: 'We could not send that reminder just now.' });
  const email = String(uploader.email).toLowerCase();
  if (!allowedRecipient(email)) return reply({ ok: true, status: 'not_sent_test_mode' });

  const appIds = Array.from(new Set(all.map((r: { application_id: string }) => r.application_id)));
  const { data: apps } = await admin.from('applications').select('id, status, answers').in('id', appIds);
  const lines: string[] = [];
  const ids: string[] = [];
  for (const r of all) {
    const a = (apps ?? []).find((x: { id: string }) => x.id === r.application_id);
    if (!a || !['draft', 'submitted', 'needs_fix'].includes(a.status)) continue;
    const answers = (a.answers ?? {}) as Record<string, unknown>;
    const student = (clean(answers.firstName, 60) + ' ' + clean(answers.lastName, 60)).trim() || 'A student';
    lines.push('- ' + student + ': ' + (r.kind === 'letter' ? 'recommendation letter' : 'transcript'));
    ids.push(r.id);
  }
  if (ids.length === 0) return reply({ ok: true, status: 'closed' });

  const token = newToken();
  const hash = await sha256Hex(token);
  const { error: linkError } = await admin.from('uploader_links').insert({ uploader_id: request.uploader_id, token_hash: hash, expires_at: cycle.fix_window_ends_at });
  if (linkError) return reply({ ok: false, problem: 'We could not send that reminder just now.' });

  const name = clean(uploader.full_name, 120) || clean(request.entered_name, 120) || 'there';
  const text = [
    'Dear ' + name + ',',
    '',
    'A friendly reminder: ' + ids.length + (ids.length === 1 ? ' item is' : ' items are') + ' still waiting from you for the Barbara C. Harris Scholarship:',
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
    return outcome === 'blocked' ? reply({ ok: true, status: 'not_sent_test_mode' }) : reply({ ok: false, problem: 'We could not send that reminder just now.' });
  }
  await admin.from('upload_requests').update({ last_sent_at: new Date().toISOString() }).in('id', ids);
  await admin.from('activity_log').insert({ actor_id: userId, action: 'request_nudged', application_id: app.id, detail: { kind, slot } });
  return reply({ ok: true, status: 'sent' });
});
