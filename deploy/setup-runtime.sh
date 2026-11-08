#!/usr/bin/env bash
set -euo pipefail
export PATH=/usr/local/bin:/usr/bin:/bin
[[ "$(id -un)" == lilaxy-deploy ]] || {
  echo 'Run as lilaxy-deploy: sudo -u lilaxy-deploy -H bash deploy/setup-runtime.sh' >&2
  exit 1
}
runtime=/srv/lilaxy/runtime
[[ -d "$runtime" && -w "$runtime" ]] || {
  echo 'First run: sudo install -d -o lilaxy-deploy -g lilaxy-deploy -m 755 /srv/lilaxy/runtime' >&2
  exit 1
}
# Outside /home so the lilaxy service can keep ProtectHome=true.
umask 022
exec 8>"$runtime/setup.lock"
flock -x 8
export NVM_DIR="$runtime/nvm"
if [[ ! -s "$NVM_DIR/nvm.sh" ]]; then
  installer=$(mktemp)
  trap 'rm -f -- "$installer"' EXIT
  mkdir -p "$NVM_DIR"
  curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh -o "$installer"
  PROFILE=/dev/null METHOD=script bash "$installer"
fi
# Load nvm explicitly, including in non-interactive SSH sessions.
set +u
source "$NVM_DIR/nvm.sh" --no-use
nvm install 24
nvm use 24
node_binary=$(nvm which 24)
set -u
node_dir=$(dirname "$(dirname "$node_binary")")
"$node_dir/bin/node" -e 'if (Number(process.versions.node.split(".")[0]) !== 24) process.exit(1)'
npm install --global --prefix "$node_dir" pnpm@11.25.0
"$node_dir/bin/pnpm" --version
ln -sfn "$node_dir" "$runtime/current.next"
mv -Tf "$runtime/current.next" "$runtime/current"
printf 'Lilaxy runtime ready: %s\n' "$runtime/current/bin"
"$runtime/current/bin/node" --version
