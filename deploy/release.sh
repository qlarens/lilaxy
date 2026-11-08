#!/usr/bin/env bash
set -euo pipefail
export PATH=/usr/local/bin:/usr/bin:/bin
sha="${1:-}"
[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || { echo 'Expected full commit SHA'; exit 1; }
base=/srv/lilaxy
exec 9>"$base/deploy.lock"
flock -x 9
release="$base/releases/$sha"
[[ ! -e "$release" ]] || { echo 'Release already exists; use a new commit'; exit 1; }
previous=$(readlink -f "$base/current" || true)
mkdir "$release"
tar -xzf "$base/incoming/$sha.tar.gz" -C "$release"
cd "$release"
pnpm install --prod --frozen-lockfile --ignore-scripts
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
