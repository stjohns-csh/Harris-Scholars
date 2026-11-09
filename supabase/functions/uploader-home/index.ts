// uploader-home: given a personal link token, returns that person's students and the state of each request.
// Only the student's name is returned (never an address, essay, answers or any file). When a link does not work it
// never says why: unknown, expired and revoked links all get the same answer.
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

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

async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d)).map((x) => x.toString(16).padStart(2, '0')).join('');
}

function tokenShapeOk(t: unknown): t is string {
  return typeof t === 'string' && t.length >= 20 && t.length <= 100 && /^[A-Za-z0-9_-]+$/.test(t);
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply({ ok: false }, 405);

  let input: Record<string, unknown> = {};
  try {
    input = await req.json();
  } catch {
    return reply({ ok: false });
  }
  if (!tokenShapeOk(input.token)) return reply({ ok: false });

  const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
  const hash = await sha256Hex(input.token);
  const { data: link } = await admin
    .from('uploader_links')
    .select('uploader_id, expires_at, revoked_at')
    .eq('token_hash', hash)
    .maybeSingle();
  if (!link || link.revoked_at || new Date(link.expires_at).getTime() <= Date.now()) return reply({ ok: false });

  const { data: requests } = await admin
    .from('upload_requests')
    .select('id, application_id, kind, slot, state, created_at')
    .eq('uploader_id', link.uploader_id)
    .order('created_at', { ascending: true });
  const list = requests ?? [];
  if (list.length === 0) return reply({ ok: false });

  const appIds = Array.from(new Set(list.map((r: { application_id: string }) => r.application_id)));
  const { data: apps } = await admin.from('applications').select('id, status, cycle_id, answers').in('id', appIds);
  const open = ['draft', 'submitted', 'needs_fix'];
  // deno-lint-ignore no-explicit-any
  const byId = new Map<string, any>((apps ?? []).filter((a: { status: string }) => open.includes(a.status)).map((a: { id: string }) => [a.id, a]));

  const items = list
    // deno-lint-ignore no-explicit-any
    .filter((r: any) => byId.has(r.application_id))
    // deno-lint-ignore no-explicit-any
    .map((r: any) => {
      const a = byId.get(r.application_id);
      const answers = (a.answers ?? {}) as Record<string, unknown>;
      const student = (clean(answers.firstName, 60) + ' ' + clean(answers.lastName, 60)).trim() || 'A student';
      return { request_id: r.id, student, kind: r.kind, slot: r.slot, state: r.state, app_id: r.application_id, file_name: null as string | null, received_at: null as string | null };
    });
  if (items.length === 0) return reply({ ok: false });

  // For items already received: the file's name and when it arrived (never the file itself).
  for (const it of items) {
    if (it.state !== 'uploaded') continue;
    const folder = it.kind === 'letter' ? 'letters' : 'transcript';
    const prefix = it.app_id + '/' + folder + '/slot' + it.slot + '-';
    const { data: f } = await admin
      .from('files')
      .select('original_name, created_at')
      .eq('application_id', it.app_id)
      .like('storage_path', prefix + '%')
      .order('created_at', { ascending: false })
      .limit(1);
    if (f && f.length > 0) {
      it.file_name = f[0].original_name ?? null;
      it.received_at = f[0].created_at ?? null;
    }
  }

  const firstApp = byId.get(list.find((r: { application_id: string }) => byId.has(r.application_id)).application_id);
  const { data: cycle } = await admin.from('cycles').select('deadline_at').eq('id', firstApp.cycle_id).maybeSingle();

  const outItems = items.map(({ app_id: _a, ...rest }) => rest);
  return reply({ ok: true, items: outItems, deadline_at: cycle?.deadline_at ?? null, expires_at: link.expires_at });
});
