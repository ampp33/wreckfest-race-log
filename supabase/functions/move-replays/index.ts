// Moves pending replays (wf1.replays, see supabase/schema.sql) from the database to the public Cloudflare R2
// bucket: upload the gzipped JSON, then mark the row stored with its public URL and clear raw. Also deletes the
// R2 files of deleted races (wf1.replay_deletions). Called every
// 10 s by pg_cron (wf1.kick_replay_mover) while anything is pending. Safe to run twice at once: the upload and
// the update are both idempotent.
//
// Secrets (supabase secrets set ...):
//   R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY  an R2 API token with Object Read & Write on the bucket
//   R2_BUCKET_URL   https://<account-id>.r2.cloudflarestorage.com/<bucket>
//   R2_PUBLIC_URL   the bucket's public base URL, e.g. https://replays.wfracelog.com or https://pub-<hash>.r2.dev
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import { AwsClient } from 'npm:aws4fetch@1.0.20';
const env = (k)=>Deno.env.get(k) ?? '';
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  db: {
    schema: 'wf1'
  }
});
const r2 = new AwsClient({
  accessKeyId: env('R2_ACCESS_KEY_ID'),
  secretAccessKey: env('R2_SECRET_ACCESS_KEY'),
  service: 's3',
  region: 'auto'
});
// PostgREST returns bytea as "\x" + hex. Decoded in place: a replay can be 10 MB, so no per-byte strings.
const hexToBytes = (hex)=>{
  const out = new Uint8Array((hex.length - 2) >> 1);
  for(let i = 0; i < out.length; i++)out[i] = parseInt(hex.substr(2 + i * 2, 2), 16);
  return out;
};
Deno.serve(async ()=>{
  const { data: rows, error } = await db.from('replays').select('race_id, attempts, races(datetime)').eq('status', 'pending').lt('attempts', 5).order('created_at').limit(20);
  if (error) return new Response(error.message, {
    status: 500
  });
  let moved = 0;
  for (const row of rows){
    // replays/YYYY/MM/DD/<id>.json by the race's UTC date (toISOString is always UTC, whatever offset
    // PostgREST returned). Only written here: readers use storage_url, never rebuild the path.
    const day = new Date(row.races.datetime).toISOString().slice(0, 10).replaceAll('-', '/');
    const key = `replays/${day}/${row.race_id}.json`;
    try {
      // raw one row at a time (not in the list query above): replays run up to 10 MB each, 20 MB as hex
      const { data: one, error: rawErr } = await db.from('replays').select('raw').eq('race_id', row.race_id).single();
      if (rawErr) throw rawErr;
      if (!one.raw) throw new Error('raw is empty');
      const res = await r2.fetch(`${env('R2_BUCKET_URL')}/${key}`, {
        method: 'PUT',
        body: hexToBytes(one.raw),
        headers: {
          'Content-Type': 'application/json',
          'Content-Encoding': 'gzip',
          'Cache-Control': 'public, max-age=31536000, immutable'
        }
      });
      if (!res.ok) throw new Error(`R2 ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const { error: upd } = await db.from('replays').update({
        status: 'stored',
        // ?v= busts the year-long immutable cache when an admin replaces a replay at the same key
        storage_url: `${env('R2_PUBLIC_URL')}/${key}?v=${Date.now()}`,
        raw: null,
        stored_at: new Date().toISOString(),
        last_error: null
      }).eq('race_id', row.race_id);
      if (upd) throw upd;
      moved++;
    } catch (e) {
      // raw stays put, so nothing is lost; the next run retries, up to 5 attempts
      await db.from('replays').update({
        attempts: row.attempts + 1,
        last_error: String(e.message ?? e).slice(0, 500)
      }).eq('race_id', row.race_id);
    }
  }
  // Deleted races' replay files (queued by a trigger on wf1.replays). R2 answers 204 for a missing key, so retries are safe.
  const { data: dels, error: delErr } = await db.from('replay_deletions').select('storage_url, attempts').lt('attempts', 5).order('created_at').limit(50);
  if (delErr) return new Response(delErr.message, {
    status: 500
  });
  let deleted = 0;
  const replaysPrefix = `${env('R2_PUBLIC_URL')}/replays/`;
  for (const del of dels){
    try {
      // Only ever delete under replays/, never whatever else a bad URL might point at.
      if (!del.storage_url.startsWith(replaysPrefix)) throw new Error('storage_url is not under R2_PUBLIC_URL/replays/');
      const key = del.storage_url.slice(env('R2_PUBLIC_URL').length + 1).split('?')[0];
      const res = await r2.fetch(`${env('R2_BUCKET_URL')}/${key}`, {
        method: 'DELETE'
      });
      if (!res.ok) throw new Error(`R2 ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const { error: rm } = await db.from('replay_deletions').delete().eq('storage_url', del.storage_url);
      if (rm) throw rm;
      deleted++;
    } catch (e) {
      await db.from('replay_deletions').update({
        attempts: del.attempts + 1,
        last_error: String(e.message ?? e).slice(0, 500)
      }).eq('storage_url', del.storage_url);
    }
  }
  return Response.json({
    pending: rows.length,
    moved,
    deletions: dels.length,
    deleted
  });
});
