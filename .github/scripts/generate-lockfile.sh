#!/usr/bin/env bash
# Generates a project with every module through a running backend and resolves its full dependency
# tree into package-lock.json (no install), so lockfile scanners see the transitive dependencies.
# usage: generate-lockfile.sh <out-dir> <nestVersion> <moduleFormat> <nodeVersion> <mainType> <linterFormatter> <testRunner>
set -euo pipefail
out=$1 nest=$2 format=$3 node=$4 main=$5 linter=$6 runner=$7
api=${API_URL:-http://localhost:9901/api}

modules='["config","graphql","i18n","necord","necord-localization","necord-pagination","necord-lavalink","nestwhats","toolkit","swagger","scalar-api-reference","prisma-standalone","husky"]'
[ "$main" = "node" ] && modules='["config","i18n","necord","necord-localization","necord-pagination","necord-lavalink","nestwhats","toolkit","swagger","scalar-api-reference","prisma-standalone","husky"]'

body=$(cat <<JSON
{"mainType":"$main","nestVersion":"$nest","moduleFormat":"$format","packageJson":{"name":"audit-$nest-$format-$node","nodeVersion":"$node"},
 "packageManager":"npm","modules":$modules,"extras":["cors","helmet","validation","compression"],"linterFormatter":"$linter",
 "docker":true,"testRunner":"$runner","moduleOptions":{"nestwhats":{"platforms":["whatsapp-web.js","baileys"]}}}
JSON
)

rm -rf "$out" && mkdir -p "$out"
curl -sSf -X POST "$api/generator" -H 'Content-Type: application/json' -d "$body" -o "$out/project.zip"
unzip -q "$out/project.zip" -d "$out" && rm "$out/project.zip"
(cd "$out" && npm install --package-lock-only --ignore-scripts --no-audit --no-fund >/dev/null)
echo "$out: $(grep -c '"node_modules/' "$out/package-lock.json") packages resolved"
