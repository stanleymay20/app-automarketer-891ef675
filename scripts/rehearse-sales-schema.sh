#!/usr/bin/env bash
# Disposable GitHub-hosted runner only. Never link to a hosted project.
set -euo pipefail
if [[ "${GITHUB_ACTIONS:-}" != true ]]; then
  echo "This rehearsal is restricted to the disposable GitHub runner."
  exit 1
fi
root="$(pwd -P)"
test -d "$root/supabase/migrations"
work="$(mktemp -d)"
cd "$work"
unset SUPABASE_ACCESS_TOKEN SUPABASE_DB_PASSWORD SUPABASE_PROJECT_ID DATABASE_URL PGHOST PGPORT PGUSER PGPASSWORD
supabase --version
supabase init
# CLI 3.4+ initializes JSONC rather than TOML; convert the locally generated config.
if [[ ! -f supabase/config.toml && -f supabase/config.jsonc ]]; then
  supabase config convert --to toml
fi
test -f supabase/config.toml
# Unique fixed ID on this ephemeral runner, no production configuration copied.
sed -i 's/^project_id = .*/project_id = "sales-release-ci"/' supabase/config.toml
grep -qx 'project_id = "sales-release-ci"' supabase/config.toml
test ! -e supabase/.temp/project-ref
test -z "$(find supabase -name '*.sql' -path '*/migrations/*' -print -quit)"
supabase db start --help
supabase db start
container=supabase_db_sales-release-ci
docker inspect "$container" >/dev/null
test "$(docker inspect -f '{{.State.Running}}' "$container")" = true
mode="$(docker inspect -f '{{.HostConfig.NetworkMode}}' "$container")"
if [[ "$mode" == host || "$mode" == container:* ]]; then
  echo "Unsafe network mode"; exit 1
fi
# Prevent historical scheduled SQL/network extensions contacting any external service.
networks="$(docker inspect -f '{{range $n, $v := .NetworkSettings.Networks}}{{$n}} {{end}}' "$container")"
for network in $networks; do docker network disconnect "$network" "$container"; done
test -z "$(docker inspect -f '{{range $n, $v := .NetworkSettings.Networks}}{{$n}}{{end}}' "$container")"
# Database accessed only inside the disconnected container via local Unix socket.
db() { docker exec -i -e PGPASSWORD=postgres "$container" psql -U postgres -d postgres -v ON_ERROR_STOP=1 "$@"; }
db -Atc "select current_database(),current_user"
count=0
while IFS= read -r -d '' migration; do
  echo "::group::Replaying $(basename "$migration")"
  db --single-transaction -f - < "$migration"
  echo "::endgroup::"
  count=$((count+1))
done < <(find "$root/supabase/migrations" -maxdepth 1 -type f -name '*.sql' -print0 | LC_ALL=C sort -z)
test "$count" -gt 0
echo "Replayed $count repository migrations"
db -f - < "$root/supabase/tests/sales-full-schema-regression.sql"
echo "Full-schema rehearsal completed; no hosted backend contacted by migration container."
