# move-replays

Copies pending race replays from `wf1.replays.raw` to the public Cloudflare R2 bucket, then marks them
`stored` with their `storage_url` and clears `raw`. pg_cron (`wf1.kick_replay_mover`, in `schema.sql`) calls
it every 10 seconds, but only while something is pending. A failed upload keeps `raw`, records
`last_error`, and is retried on the next run (5 attempts at most; reset `attempts` to 0 to retry again).

## One-time setup

1. **R2 bucket** (Cloudflare dashboard → R2): create a bucket and turn on public access, either through a
   custom domain (e.g. `replays.wfracelog.com`) or the `r2.dev` URL. Add a CORS policy so the site can
   fetch from it:
   ```json
   [{ "AllowedOrigins": ["https://wfracelog.com", "http://localhost:5173"], "AllowedMethods": ["GET"] }]
   ```
2. **R2 API token** (R2 → Manage API tokens): Object Read & Write, scoped to that bucket. Keep its Access
   Key ID, Secret Access Key, and the S3 endpoint `https://<account-id>.r2.cloudflarestorage.com`.
3. **Function secrets and deploy** (Supabase CLI, from the repo root):
   ```sh
   supabase secrets set R2_ACCESS_KEY_ID=... R2_SECRET_ACCESS_KEY=... \
     R2_BUCKET_URL=https://<account-id>.r2.cloudflarestorage.com/<bucket> \
     R2_PUBLIC_URL=https://replays.wfracelog.com
   supabase functions deploy move-replays --no-verify-jwt
   ```
   `--no-verify-jwt`: pg_cron calls it without a user token. Anyone calling it can only make it move pending
   replays sooner.
4. **Project URL in Vault** (SQL editor, once), which the cron job uses to find the function:
   ```sql
   select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
   ```
5. **Deploy `supabase/schema.sql`** (it enables pg_cron and pg_net and schedules the job). Do this before
   shipping the site build: the race lists now ask for each race's replay.

Check on it with `select race_id, status, attempts, last_error from wf1.replays order by created_at desc`,
and `select * from cron.job_run_details order by start_time desc limit 5`.
