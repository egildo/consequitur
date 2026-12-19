#!/bin/sh
# Publishes the package in this folder, unless npm already has its version. Run by .github/workflows/publish.yml.
#
# One tag can start two runs, and npm takes a minute or more to show a version it has accepted. So a refusal because
# the version is taken is not yet a failure: ask npm until it shows the version, and compare it with ours.
set -eu

package=$(node -p 'const p = require("./package.json"); `${p.name}@${p.version}`')
on_npm() { npm view "$package" dist.shasum --prefer-online 2>/dev/null || true; }

if [ -n "$(on_npm)" ]; then
  echo "$package is already on npm"
  exit 0
fi

tarball=$(pnpm pack --pack-destination "$RUNNER_TEMP" | tail -1)
ours=$(shasum "$tarball" | cut -d ' ' -f 1)
log=$RUNNER_TEMP/publish.log

if npm publish "$tarball" --access public --provenance=false >"$log" 2>&1; then
  cat "$log"
  exit 0
fi
cat "$log"
grep -qi 'cannot publish over' "$log" || exit 1

echo "$package is taken: waiting for npm to show it"
tries=0
while theirs=$(on_npm); [ -z "$theirs" ]; do
  tries=$((tries + 1))
  if [ "$tries" -ge 20 ]; then
    echo "npm refused $package as taken, and does not show it: look at the package's staged versions on npmjs.com"
    exit 1
  fi
  sleep "${PUBLISH_WAIT:-15}"
done
if [ "$theirs" != "$ours" ]; then
  echo "npm has another build of $package: $theirs, not $ours"
  exit 1
fi
echo "$package was published by another run, and is this build"
