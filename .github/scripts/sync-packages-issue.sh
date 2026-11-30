#!/usr/bin/env bash
# Keeps a single issue in sync with the generator packages report.
# Env: GH_TOKEN, ACTIONABLE (true/false), ASSIGNEE. Usage: sync-packages-issue.sh <report.md>
set -euo pipefail
report=$1
label=generator-packages
title="Generator packages: updates and vulnerabilities"

gh label create "$label" --color D93F0B --description "Catalog versions used by generated projects" --force >/dev/null
number=$(gh issue list --label "$label" --state open --json number --jq '.[0].number // empty')

if [ "$ACTIONABLE" != "true" ]; then
  if [ -n "$number" ]; then
    gh issue close "$number" --comment "Every generator package is up to date and free of fixable vulnerabilities."
  fi
  exit 0
fi

if [ -z "$number" ]; then
  gh issue create --title "$title" --label "$label" --assignee "$ASSIGNEE" --body-file "$report"
  exit 0
fi

# Editing the body sends no notification, so new table rows also go out as a comment
previous=$(mktemp)
gh issue view "$number" --json body --jq .body > "$previous"
# Rows of the collapsed "capped on purpose" section are informational
added=$(sed '/^<details>/,$d' "$report" | grep '^| `' | grep -vxFf "$previous" || true)
gh issue edit "$number" --body-file "$report" >/dev/null
if [ -n "$added" ]; then
  printf 'New in this run:\n\n%s\n\nFull report in the issue description.\n' "$(printf '%s\n' "$added" | sed 's/^| `\([^`]*\)` | `\([^`]*\)` | \([^ |]*\) | \([^|]*\)|.*/- `\1` (`\2`, installs \3): \4/')" \
    | gh issue comment "$number" --body-file -
fi
