// send-requests: emails the counselor and the two recommenders their private upload links.
// Called by the student's browser after part 6 (and again after submitting; it is safe to call many times).
// Secrets (set in the Supabase dashboard, never in files or chat): RESEND_API_KEY.
// Optional settings: SITE_URL, CONTACT_EMAIL, EMAIL_FROM, EMAIL_ALLOWED_RECIPIENTS, EMAIL_ALLOW_ALL.
// TEST GUARD: until EMAIL_ALLOW_ALL is set to yes, mail goes only to EMAIL_ALLOWED_RECIPIENTS (default gpollach@gmail.com),
// so fake recommenders can never email a real person.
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
const MAX_CORRECTIONS = 2;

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

const SLOTS = [
  { kind: 'transcript', slot: 1, nameKey: 'counselorName', emailKey: 'counselorEmail' },
  { kind: 'letter', slot: 1, nameKey: 'r1Name', emailKey: 'r1Email' },
  { kind: 'letter', slot: 2, nameKey: 'r2Name', emailKey: 'r2Email' },
];

function reply(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

// One line of plain text, so nothing typed by a student can add lines to an email.
function clean(v: unknown, max = 120): string {
  if (typeof v !== 'string') return '';
  return v.split(String.fromCharCode(10)).join(' ').split(String.fromCharCode(13)).join(' ').trim().slice(0, max);
}

function validEmail(e: string): boolean {
  if (e.length < 5 || e.length > 200 || e.includes(' ') || e.includes('%')) return false;
  const parts = e.split('@');
  return parts.length === 2 && parts[0].length > 0 && parts[1].includes('.') && !parts[1].startsWith('.') && !parts[1].endsWith('.');
}

function allowedRecipient(email: string): boolean {
  if (ALLOW_ALL) return true;
  const parts = email.split('@');
  const base = parts[0].split('+')[0] + '@' + parts[1];
  return ALLOWED.includes(email) || ALLOWED.includes(base);
}

function day(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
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
    headers: { Authorization: `Bearer ${RESEND_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: FROM, to: [to], ...(CHAIR_CC && allowedRecipient(CHAIR_CC) && CHAIR_CC !== to.toLowerCase() ? { cc: [CHAIR_CC] } : {}), reply_to: CONTACT_EMAIL, subject, text }),
  });
  if (res.ok) return 'sent';
  const body = await res.json().catch(() => ({}));
  if (res.status === 403 && /testing emails/i.test(String(body?.message ?? ''))) return 'blocked';
  console.error('Resend refused a message, status ' + res.status);
  return 'error';
}

// deno-lint-ignore no-explicit-any
async function ensureUploader(admin: any, email: string, name: string): Promise<string | null> {
  const find = async () => {
    const { data } = await admin.from('uploaders').select('id, email, full_name').ilike('email', email);
    // deno-lint-ignore no-explicit-any
    return (data ?? []).find((r: any) => String(r.email).toLowerCase() === email) ?? null;
  };
  const found = await find();
  if (found) {
    if (!found.full_name) await admin.from('uploaders').update({ full_name: name }).eq('id', found.id);
    return found.id;
  }
  const { data, error } = await admin.from('uploaders').insert({ email, full_name: name }).select('id').single();
  if (!error && data) return data.id;
  const again = await find();
  return again ? again.id : null;
}

interface Pending {
  key: string;
  requestId: string;
  uploaderId: string;
  name: string;
  email: string;
  kind: string;
  slot: number;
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
  const { data: app } = await admin
    .from('applications')
    .select('id, student_id, status, cycle_id, answers')
    .eq('id', applicationId)
    .maybeSingle();
  if (!app || app.student_id !== userId) return reply({ ok: false, problem: 'We could not find that application.' }, 404);
  if (!['draft', 'submitted', 'needs_fix'].includes(app.status)) return reply({ ok: false, problem: 'This application is closed.' }, 409);

  const { data: cycle } = await admin.from('cycles').select('deadline_at, fix_window_ends_at').eq('id', app.cycle_id).single();
  if (!cycle || new Date(cycle.fix_window_ends_at).getTime() <= Date.now()) {
    return reply({ ok: false, problem: 'The time for sending these requests has ended.' }, 409);
  }

  const answers = (app.answers ?? {}) as Record<string, unknown>;
  const student = (clean(answers.firstName, 60) + ' ' + clean(answers.lastName, 60)).trim() || 'A student';

  const status: Record<string, string> = {};
  const toSend: Pending[] = [];

  for (const s of SLOTS) {
    const key = s.kind + s.slot;
    const name = clean(answers[s.nameKey]);
    const email = clean(answers[s.emailKey], 200).toLowerCase();
    if (name === '' || !validEmail(email)) {
      status[key] = 'incomplete';
      continue;
    }
    const { data: existing } = await admin
      .from('upload_requests')
      .select('id, state, entered_email, last_sent_at, uploader_id')
      .eq('application_id', app.id)
      .eq('kind', s.kind)
      .eq('slot', s.slot)
      .maybeSingle();

    if (!existing) {
      const uploaderId = await ensureUploader(admin, email, name);
      if (!uploaderId) {
        status[key] = 'error';
        continue;
      }
      const { data: made, error } = await admin
        .from('upload_requests')
        .insert({ application_id: app.id, kind: s.kind, slot: s.slot, uploader_id: uploaderId, entered_name: name, entered_email: email })
        .select('id')
        .single();
      if (error || !made) {
        status[key] = error && error.code === '23505' ? 'already_sent' : 'error';
        continue;
      }
      toSend.push({ key, requestId: made.id, uploaderId, name, email, kind: s.kind, slot: s.slot });
      continue;
    }

    if (String(existing.entered_email ?? '').toLowerCase() === email) {
      if (existing.state === 'uploaded') status[key] = 'received';
      else if (existing.last_sent_at === null && existing.state === 'waiting' && existing.uploader_id) {
        toSend.push({ key, requestId: existing.id, uploaderId: existing.uploader_id, name, email, kind: s.kind, slot: s.slot });
      } else status[key] = 'already_sent';
      continue;
    }

    // The student changed this address.
    if (existing.state === 'uploaded') {
      status[key] = 'already_received';
      continue;
    }
    const { count } = await admin
      .from('activity_log')
      .select('id', { count: 'exact', head: true })
      .eq('application_id', app.id)
      .eq('action', 'request_address_changed')
      .contains('detail', { kind: s.kind, slot: s.slot });
    if ((count ?? 0) >= MAX_CORRECTIONS) {
      status[key] = 'too_many_changes';
      continue;
    }
    const uploaderId = await ensureUploader(admin, email, name);
    if (!uploaderId) {
      status[key] = 'error';
      continue;
    }
    await admin
      .from('upload_requests')
      .update({ uploader_id: uploaderId, entered_name: name, entered_email: email, state: 'waiting', last_sent_at: null })
      .eq('id', existing.id);
    await admin.from('activity_log').insert({ actor_id: userId, action: 'request_address_changed', application_id: app.id, detail: { kind: s.kind, slot: s.slot } });
    toSend.push({ key, requestId: existing.id, uploaderId, name, email, kind: s.kind, slot: s.slot });
  }

  // One email per person, even if the same person was named twice.
  const groups = new Map<string, Pending[]>();
  for (const p of toSend) {
    const g = groups.get(p.uploaderId) ?? [];
    g.push(p);
    groups.set(p.uploaderId, g);
  }

  for (const group of groups.values()) {
    const first = group[0];
    const mark = (value: string) => group.forEach((g) => (status[g.key] = value));
    if (!allowedRecipient(first.email)) {
      mark('not_sent_test_mode');
      continue;
    }
    const letters = group.filter((g) => g.kind === 'letter').length;
    const parts: string[] = [];
    if (group.some((g) => g.kind === 'transcript')) parts.push('their most recent transcript');
    if (letters === 1) parts.push('a recommendation letter');
    if (letters > 1) parts.push(letters + ' recommendation letters');
    const what = parts.join(' and ');

    const token = newToken();
    const hash = await sha256Hex(token);
    const { error: linkError } = await admin
      .from('uploader_links')
      .insert({ uploader_id: first.uploaderId, token_hash: hash, expires_at: cycle.fix_window_ends_at });
    if (linkError) {
      mark('error');
      continue;
    }

    const lines = [
      'Dear ' + first.name + ',',
      '',
      student + ' has begun an application to the Barbara C. Harris Scholars Program for Truth and Reparations, offered by the Episcopal Diocese of Long Island, and has asked you to send ' + what + '. Thank you for considering it.',
      '',
      'You do not need an account. Please use your private link:',
      '',
      SITE_URL + '/send/' + token,
      '',
      'Please keep it to yourself, since anyone with the link can upload for you. The deadline is ' + day(cycle.deadline_at) + ', and the link stops working after ' + day(cycle.fix_window_ends_at) + '.',
      '',
    ];
    if (letters > 0) {
      lines.push('Letters are seen only by the scholarship committee. The student can see that a letter has arrived but not what it says.', '');
    }
    lines.push(
      'Questions? Reply to this email or write to ' + CONTACT_EMAIL + '.',
      '',
      'With thanks,',
      'The Barbara C. Harris Scholars Program Committee',
      'Episcopal Diocese of Long Island',
    );

    const outcome = await sendMail(first.email, 'A student has asked for your help with the Barbara C. Harris Scholarship', lines.join(String.fromCharCode(10)));
    if (outcome !== 'sent') {
      await admin.from('uploader_links').delete().eq('token_hash', hash);
      mark(outcome === 'blocked' ? 'not_sent_test_mode' : 'error');
      continue;
    }
    await admin.from('upload_requests').update({ last_sent_at: new Date().toISOString() }).in('id', group.map((g) => g.requestId));
    await admin
      .from('activity_log')
      .insert(group.map((g) => ({ actor_id: userId, action: 'request_email_sent', application_id: app.id, detail: { kind: g.kind, slot: g.slot } })));
    mark('sent');
  }

  return reply({ ok: true, results: SLOTS.map((s) => ({ kind: s.kind, slot: s.slot, status: status[s.kind + s.slot] ?? 'error' })) });
});
