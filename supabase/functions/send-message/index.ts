// send-message: the chair writes an email inside the portal and sends it to one applicant, all applicants,
// applicants whose papers are not all in, or the reviewers.
// Rules built in: the chair is always copied; a parent or guardian is copied on every email to an applicant who is
// under 18 on the day it is sent; each person gets their own copy, so no one sees anyone else's address.
// Called by a signed-in chair or administrator only. Secrets: RESEND_API_KEY. Optional settings are the same as send-requests
// (EMAIL_FROM, CONTACT_EMAIL, CHAIR_CC_EMAIL, EMAIL_ALLOWED_RECIPIENTS, EMAIL_ALLOW_ALL). The same test guard applies.
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const RESEND_KEY = Deno.env.get('RESEND_API_KEY') ?? '';
const CONTACT_EMAIL = Deno.env.get('CONTACT_EMAIL') ?? 'gideon@stjcsh.org';
const CHAIR_RAW = (Deno.env.get('CHAIR_CC_EMAIL') ?? CONTACT_EMAIL).trim().toLowerCase();
const CHAIR_CC = CHAIR_RAW === 'none' ? '' : CHAIR_RAW;
const FROM = Deno.env.get('EMAIL_FROM') ?? 'Barbara C. Harris Scholars Program (test) <onboarding@resend.dev>';
const ALLOW_ALL = Deno.env.get('EMAIL_ALLOW_ALL') === 'yes';
const ALLOWED = (Deno.env.get('EMAIL_ALLOWED_RECIPIENTS') ?? 'gpollach@gmail.com')
  .split(',')
  .map((s) => s.trim().toLowerCase())
  .filter((s) => s !== '');

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function reply(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

function oneLine(v: unknown, max: number): string {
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

// Under 18 on the day of sending, from the date of birth on the application (YYYY-MM-DD).
function isUnder18(dob: unknown, today: Date = new Date()): boolean {
  if (typeof dob !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return false;
  const [y, m, d] = dob.split('-').map(Number);
  let age = today.getUTCFullYear() - y;
  const hadBirthday = today.getUTCMonth() + 1 > m || (today.getUTCMonth() + 1 === m && today.getUTCDate() >= d);
  if (!hadBirthday) age -= 1;
  return age < 18;
}

async function sendOne(to: string, cc: string[], subject: string, text: string): Promise<'sent' | 'blocked' | 'error'> {
  if (!allowedRecipient(to)) return 'blocked';
  if (!RESEND_KEY) return 'error';
  const ccOk = Array.from(new Set(cc.filter((c) => c !== '' && c !== to && allowedRecipient(c))));
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + RESEND_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: FROM, to: [to], ...(ccOk.length ? { cc: ccOk } : {}), reply_to: CONTACT_EMAIL, subject, text }),
  });
  if (res.ok) return 'sent';
  console.error('Resend refused a message, status ' + res.status);
  return 'error';
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply({ ok: false, problem: 'Use POST.' }, 405);

  // Who is asking? Must be a signed-in chair or administrator.
  const auth = req.headers.get('Authorization') ?? '';
  const asUser = createClient(SUPABASE_URL, ANON_KEY, { global: { headers: { Authorization: auth } } });
  const { data: u } = await asUser.auth.getUser();
  if (!u || !u.user) return reply({ ok: false, problem: 'Please sign in.' }, 401);
  const admin = createClient(SUPABASE_URL, SERVICE_KEY);
  const { data: me } = await admin.from('profiles').select('id, role').eq('id', u.user.id).maybeSingle();
  if (!me || (me.role !== 'chair' && me.role !== 'administrator')) return reply({ ok: false, problem: 'Only the chair can send messages.' }, 403);

  let input: Record<string, unknown> = {};
  try { input = await req.json(); } catch { /* handled below */ }
  const audience = String(input.audience ?? '');
  const subject = oneLine(input.subject, 150);
  const message = typeof input.message === 'string' ? input.message.trim().slice(0, 8000) : '';
  const applicationId = typeof input.applicationId === 'string' ? input.applicationId : '';
  if (!['applicant', 'applicants', 'incomplete_applicants', 'reviewers'].includes(audience)) return reply({ ok: false, problem: 'Choose who this message is for.' }, 400);
  if (subject === '' || message === '') return reply({ ok: false, problem: 'Please add a subject and a message.' }, 400);

  // Build the list: { to, cc[] }
  const people: { to: string; cc: string[]; guardian: boolean }[] = [];
  if (audience === 'reviewers') {
    const { data } = await admin.from('profiles').select('email').eq('role', 'reviewer');
    for (const r of data ?? []) {
      const e = String(r.email ?? '').trim().toLowerCase();
      if (validEmail(e)) people.push({ to: e, cc: [CHAIR_CC], guardian: false });
    }
  } else {
    let q = admin.from('applications').select('id, status, answers, guardian_email, student_id, profiles:student_id(email)').neq('status', 'withdrawn');
    if (audience === 'applicant') q = q.eq('id', applicationId);
    if (audience === 'incomplete_applicants') q = q.in('status', ['draft', 'needs_fix']);
    const { data } = await q;
    // deno-lint-ignore no-explicit-any
    for (const a of (data ?? []) as any[]) {
      const prof = Array.isArray(a.profiles) ? a.profiles[0] : a.profiles;
      const answers = a.answers ?? {};
      const e = String(prof?.email ?? answers.contactEmail ?? '').trim().toLowerCase();
      if (!validEmail(e)) continue;
      const g = String(a.guardian_email ?? '').trim().toLowerCase();
      const copyGuardian = isUnder18(answers.dob) && validEmail(g);
      people.push({ to: e, cc: [CHAIR_CC, ...(copyGuardian ? [g] : [])], guardian: copyGuardian });
    }
  }
  if (people.length === 0) return reply({ ok: false, problem: 'No one to send to.' }, 400);

  let sent = 0, blocked = 0, failed = 0, guardians = 0;
  for (const p of people) {
    const outcome = await sendOne(p.to, p.cc, subject, message);
    if (outcome === 'sent') { sent += 1; if (p.guardian) guardians += 1; }
    else if (outcome === 'blocked') blocked += 1;
    else failed += 1;
  }

  await admin.from('messages').insert({
    sent_by: me.id, audience, application_id: audience === 'applicant' && applicationId ? applicationId : null,
    subject, body: message, recipient_count: sent, guardians_copied: guardians,
  });
  await admin.from('activity_log').insert({
    actor_id: me.id, action: 'message_sent', application_id: audience === 'applicant' && applicationId ? applicationId : null,
    detail: { audience, sent, blocked_by_test_mode: blocked, failed },
  });
  return reply({ ok: true, sent, guardians_copied: guardians, not_sent_test_mode: blocked, failed });
});
