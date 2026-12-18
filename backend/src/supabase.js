/**
 * Supabase: every enquiry, chat lead, job application, call-back request,
 * voicemail, service ticket and incoming email is also pushed to your
 * Supabase project, so the team can see and work on them in the Supabase
 * dashboard (or any tool connected to it).
 *
 * Off until both secrets are set:
 *   SUPABASE_URL          https://<project>.supabase.co
 *   SUPABASE_SERVICE_KEY  the service_role key (Project settings > API). Server only.
 * Optional:
 *   SUPABASE_BUCKET       storage bucket for photos and CVs (default "meso-uploads")
 *
 * Tables: supabase/schema.sql. Row Level Security is on with no public policies,
 * so only this Worker (service key) can read or write.
 *
 * D1 stays the Worker's own working store (chat state, rate limits); a
 * Supabase outage never loses an enquiry, it is logged and retried by the
 * daily health job (see index.js scheduled()).
 */
const on = (env) => !!(env.SUPABASE_URL && env.SUPABASE_SERVICE_KEY);
const base = (env) => env.SUPABASE_URL.replace(/\/+$/, '');
const auth = (env) => ({
  apikey: env.SUPABASE_SERVICE_KEY,
  authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}`,
});

export const supabaseOn = on;

/** Insert (or update on id) one row. Returns true when stored, null when Supabase is off. */
export async function push(env, table, row) {
  if (!on(env)) return null;
  try {
    const r = await fetch(`${base(env)}/rest/v1/${table}?on_conflict=id`, {
      method: 'POST',
      headers: {
        ...auth(env),
        'content-type': 'application/json',
        prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify(row),
    });
    if (!r.ok) {
      console.error('supabase push failed', table, r.status, (await r.text()).slice(0, 300));
      return false;
    }
    return true;
  } catch (e) {
    console.error('supabase push failed', table, e.message);
    return false;
  }
}

/** Upload a file to Supabase Storage. Returns the object path, or null. */
export async function upload(env, path, buf, type) {
  if (!on(env)) return null;
  const bucket = env.SUPABASE_BUCKET || 'meso-uploads';
  try {
    const r = await fetch(`${base(env)}/storage/v1/object/${bucket}/${path}`, {
      method: 'POST',
      headers: { ...auth(env), 'content-type': type || 'application/octet-stream', 'x-upsert': 'true' },
      body: buf,
    });
    if (!r.ok) {
      console.error('supabase upload failed', r.status, (await r.text()).slice(0, 200));
      return null;
    }
    return `${bucket}/${path}`;
  } catch (e) {
    console.error('supabase upload failed', e.message);
    return null;
  }
}

/** Health check: can we reach the REST API with this key? */
export async function ping(env) {
  if (!on(env)) return { configured: false };
  try {
    const r = await fetch(`${base(env)}/rest/v1/leads?select=id&limit=1`, { headers: auth(env) });
    return { configured: true, ok: r.ok, status: r.status };
  } catch (e) {
    return { configured: true, ok: false, error: e.message };
  }
}
