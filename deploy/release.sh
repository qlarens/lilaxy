#!/usr/bin/env bash
set -euo pipefail
runtime_bin=/srv/lilaxy/runtime/current/bin
export PATH="$runtime_bin:/usr/local/bin:/usr/bin:/bin"
sha="${1:-}"
[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || { echo 'Expected full commit SHA'; exit 1; }
# SSH does not load interactive shell profiles. Use the same private runtime
# as systemd, without falling back to another site's system Node.js.
[[ -x "$runtime_bin/node" && -x "$runtime_bin/pnpm" ]] || {
  echo 'Lilaxy runtime missing. Run deploy/setup-runtime.sh as lilaxy-deploy first.' >&2
  exit 1
}
"$runtime_bin/node" -e 'if (Number(process.versions.node.split(".")[0]) !== 24) { console.error(`Lilaxy requires Node.js 24; ${process.execPath} is ${process.version}. Run deploy/setup-runtime.sh as lilaxy-deploy.`); process.exit(1); }'
"$runtime_bin/pnpm" --version
base=/srv/lilaxy
exec 9>"$base/deploy.lock"
flock -x 9
release="$base/releases/$sha"
[[ ! -e "$release" ]] || { echo 'Release already exists; use a new commit'; exit 1; }
previous=$(readlink -f "$base/current" || true)
mkdir "$release"
tar -xzf "$base/incoming/$sha.tar.gz" -C "$release"
cd "$release"
"$runtime_bin/pnpm" install --prod --frozen-lockfile --ignore-scripts
ln -s "$release" "$base/current.next"
mv -Tf "$base/current.next" "$base/current"
rollback() {
  if [[ -n "$previous" && -d "$previous" ]]; then
    ln -s "$previous" "$base/current.rollback"
    mv -Tf "$base/current.rollback" "$base/current"
    sudo /usr/bin/systemctl restart lilaxy
    echo "Rolled back to $previous"
  else
    sudo /usr/bin/systemctl stop lilaxy
    echo 'Initial release failed; service stopped'
  fi
}
trap 'rollback' ERR
sudo /usr/bin/systemctl restart lilaxy
sleep 3
for attempt in {1..20}; do
  if curl --fail --silent --max-time 3 http://127.0.0.1:4173/api/health >/dev/null; then
    trap - ERR
    echo "Deployed $sha"
    exit 0
  fi
  sleep 2
done
echo 'Health check failed'
false
