#!/usr/bin/env bash
# One-off: move flat R2 replays (replays/<id>.json) into replays/YYYY/MM/DD/<id>.json, by the race's
# UTC date, the same rule as supabase/functions/move-replays, and repoint wf1.replays.storage_url.
# Deploy the updated move-replays function first so new uploads land in the new layout.
#
#   tools/move-replays-to-date-folders.sh <bucket>               copy, verify, update the DB (old files stay)
#   tools/move-replays-to-date-folders.sh <bucket> --delete-old  then, once the site works, delete the flat files
#
# Needs: rclone remote "r2:", supabase CLI linked to the project, jq, curl. Safe to re-run.
set -euo pipefail
bucket=${1:?usage: $0 <r2-bucket> [--delete-old]}
public=https://data.wfracelog.com

# Flat-layout rows only, so a re-run skips what's already moved.
sql="select x.race_id, x.storage_url,
            'replays/' || to_char(r.datetime at time zone 'UTC', 'YYYY/MM/DD') || '/' || x.race_id || '.json' as new_key
     from wf1.replays x join wf1.races r on r.id = x.race_id
     where x.status = 'stored' and x.storage_url ~ '^$public/replays/[^/]+\.json'"

if [[ ${2:-} == --delete-old ]]; then
  # The old flat keys of every row now in the dated layout.
  supabase db query --linked --agent no --output-format json \
      "select 'replays/' || race_id || '.json' as key from wf1.replays where storage_url ~ '/replays/\d{4}/\d{2}/\d{2}/'" \
    | jq -r '.[].key' | while read -r key; do
        rclone deletefile "r2:$bucket/$key" 2>/dev/null && echo "deleted $key" || echo "gone already: $key"
      done
  exit
fi

rows=$(supabase db query --linked --agent no --output-format json "$sql" | jq -c '.[]')
[[ -z $rows ]] && { echo "nothing to move"; exit; }

updates=()
while read -r row; do
  id=$(jq -r .race_id <<<"$row")
  old_url=$(jq -r .storage_url <<<"$row")
  new_key=$(jq -r .new_key <<<"$row")
  old_key=${old_url#"$public/"}; old_key=${old_key%%\?*}
  # Server-side copy keeps Content-Type / Content-Encoding: gzip / Cache-Control.
  # --s3-no-check-bucket: a bucket-scoped R2 token gets 403 on rclone's create-bucket check.
  rclone copyto --s3-no-check-bucket "r2:$bucket/$old_key" "r2:$bucket/$new_key"
  # Cloudflare drops the gzip header for clients that don't accept gzip, so ask like a browser does.
  enc=$(curl -sfI -H 'Accept-Encoding: gzip' "$public/$new_key" | tr -d '\r' | awk -F': ' 'tolower($1)=="content-encoding"{print $2}')
  [[ $enc == gzip ]] || { echo "FAILED verify $new_key (content-encoding='$enc'), stopping; DB untouched" >&2; exit 1; }
  echo "copied $old_key -> $new_key"
  updates+=("('$id'::uuid, '$old_url', '$public/$new_key')")
done <<<"$rows"

# One statement; the old-URL guard skips any row an admin re-uploaded meanwhile.
values=$(IFS=,; echo "${updates[*]}")
supabase db query --linked "update wf1.replays x set storage_url = v.new_url
  from (values $values) v(race_id, old_url, new_url)
  where x.race_id = v.race_id and x.storage_url = v.old_url"
echo "updated ${#updates[@]} rows. Check a replay on the site, then re-run with --delete-old."
