// uploader-upload: a counselor or recommender uploads a transcript or letter through their personal link.
// Checks the link, that the request is theirs, the real file type (not the name) and the size; stores the file in the
// private bucket; records it; marks the request received; sends a receipt. Uploading again replaces the earlier file.
// Secrets: RESEND_API_KEY. Optional: CONTACT_EMAIL, EMAIL_FROM, EMAIL_ALLOWED_RECIPIENTS, EMAIL_ALLOW_ALL (see send-requests).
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

const MAX_BYTES = 10 * 1024 * 1024;
const MAX_UPLOADS_PER_ITEM = 5;
const BUCKET = 'application-files';
const TOO_BIG = 'That file is larger than 10 MB. Please upload a smaller file.';
const WRONG_TYPE = 'We can accept a PDF, JPG or PNG file. Please choose one of those.';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function reply(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}
const FAIL = { ok: false, problem: 'We could not accept that upload. Please check your link, or write to ' + CONTACT_EMAIL + '.' };

function clean(v: unknown, max = 120): string {
  if (typeof v !== 'string') return '';
  return v.split(String.fromCharCode(10)).join(' ').split(String.fromCharCode(13)).join(' ').trim().slice(0, max);
}

async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d)).map((x) => x.toString(16).padStart(2, '0')).join('');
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
  console.error('Resend refused a receipt, status ' + res.status);
  return 'error';
}

// The real type, read from the first bytes of the file (the name and the browser's label are not trusted).
function sniff(b: Uint8Array): 'pdf' | 'jpg' | 'png' | null {
  if (b.length >= 5 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 && b[4] === 0x2d) return 'pdf';
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'png';
  return null;
}
const MIME = { pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png' } as const;

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply({ ok: false }, 405);

  const length = Number(req.headers.get('content-length') ?? '0');
  if (length > MAX_BYTES + 200000) return reply({ ok: false, problem: TOO_BIG });

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return reply(FAIL);
  }
  const token = form.get('token');
  const requestId = form.get('request_id');
  const file = form.get('file');
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{20,100}$/.test(token)) return reply(FAIL);
  if (typeof requestId !== 'string' || !/^[0-9a-f-]{36}$/.test(requestId)) return reply(FAIL);
  if (!(file instanceof File)) return reply(FAIL);
  if (file.size === 0) return reply({ ok: false, problem: 'That file looks empty. Please choose another.' });
  if (file.size > MAX_BYTES) return reply({ ok: false, problem: TOO_BIG });

  const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
  const { data: link } = await admin
    .from('uploader_links')
    .select('uploader_id, expires_at, revoked_at')
    .eq('token_hash', await sha256Hex(token))
    .maybeSingle();
  if (!link || link.revoked_at || new Date(link.expires_at).getTime() <= Date.now()) return reply(FAIL);

  const { data: request } = await admin
    .from('upload_requests')
    .select('id, application_id, kind, slot, state, uploader_id')
    .eq('id', requestId)
    .maybeSingle();
  if (!request || request.uploader_id !== link.uploader_id) return reply(FAIL);

  const { data: app } = await admin.from('applications').select('id, status, cycle_id, answers').eq('id', request.application_id).maybeSingle();
  if (!app || !['draft', 'submitted', 'needs_fix'].includes(app.status)) return reply(FAIL);
  const { data: cycle } = await admin.from('cycles').select('fix_window_ends_at').eq('id', app.cycle_id).maybeSingle();
  if (!cycle || new Date(cycle.fix_window_ends_at).getTime() <= Date.now()) return reply(FAIL);

  const { count } = await admin
    .from('activity_log')
    .select('id', { count: 'exact', head: true })
    .eq('application_id', app.id)
    .eq('action', 'file_uploaded')
    .contains('detail', { kind: request.kind, slot: request.slot });
  if ((count ?? 0) >= MAX_UPLOADS_PER_ITEM) {
    return reply({ ok: false, problem: 'This item has been uploaded several times already. Please write to ' + CONTACT_EMAIL + ' for help.' });
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniff(bytes);
  if (!type) return reply({ ok: false, problem: WRONG_TYPE });

  const folder = request.kind === 'letter' ? 'letters' : 'transcript';
  const prefix = app.id + '/' + folder + '/slot' + request.slot + '-';
  const path = prefix + Date.now() + '.' + type;
  const { error: putError } = await admin.storage.from(BUCKET).upload(path, bytes, { contentType: MIME[type], upsert: false });
  if (putError) {
    console.error('Storage refused an upload');
    return reply({ ok: false, problem: 'Something went wrong while saving. Please try again.' });
  }

  // First-pass check only: a file this small is almost certainly empty. The chair always decides; a fuller check is not built yet.
  const blank = bytes.length < 1500;
  const { error: rowError } = await admin.from('files').insert({
    application_id: app.id,
    kind: request.kind,
    storage_path: path,
    original_name: clean(file.name, 150),
    uploaded_by_uploader: link.uploader_id,
    blank_flag: blank,
  });
  if (rowError) {
    await admin.storage.from(BUCKET).remove([path]);
    return reply({ ok: false, problem: 'Something went wrong while saving. Please try again.' });
  }

  // A new upload replaces the earlier file for this same item.
  const { data: older } = await admin.from('files').select('id, storage_path').eq('application_id', app.id).like('storage_path', prefix + '%').neq('storage_path', path);
  if (older && older.length > 0) {
    await admin.storage.from(BUCKET).remove(older.map((o: { storage_path: string }) => o.storage_path));
    await admin.from('files').delete().in('id', older.map((o: { id: string }) => o.id));
  }

  const now = new Date().toISOString();
  await admin.from('upload_requests').update({ state: 'uploaded', uploaded_at: now }).eq('id', request.id);
  await admin.from('activity_log').insert({ action: 'file_uploaded', application_id: app.id, detail: { kind: request.kind, slot: request.slot, blank_flag: blank } });

  // Receipt to the uploader (approved wording).
  let receipt = 'not_sent';
  const { data: uploader } = await admin.from('uploaders').select('email').eq('id', link.uploader_id).maybeSingle();
  if (uploader?.email) {
    const answers = (app.answers ?? {}) as Record<string, unknown>;
    const student = (clean(answers.firstName, 60) + ' ' + clean(answers.lastName, 60)).trim() || 'the student';
    const what = request.kind === 'letter' ? 'letter' : 'transcript';
    const text = [
      'Thank you. We received the ' + what + ' for ' + student + ' on ' + day(now) + '.',
      '',
      'If this was the wrong file, upload again from your link before ' + day(cycle.fix_window_ends_at) + '.',
      '',
      'The Barbara C. Harris Scholars Program Committee',
      'Episcopal Diocese of Long Island',
    ].join(String.fromCharCode(10));
    const outcome = await sendMail(String(uploader.email).toLowerCase(), 'We received the ' + what + ' for ' + student, text);
    if (outcome === 'sent') receipt = 'sent';
  }

  return reply({ ok: true, receipt });
});
