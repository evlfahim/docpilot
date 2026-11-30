#!/bin/sh
# DocPilot pre-commit hook: fail the commit if docs have stale claims.
# Install: cp scripts/pre-commit.sh .git/hooks/pre-commit && chmod +x .git/hooks/pre-commit
set -e

ROOT="$(git rev-parse --show-toplevel 2>/dev/null)" || { echo "docpilot: not a git repo" >&2; exit 0; }

if command -v docpilot >/dev/null 2>&1; then
  docpilot scan "$ROOT" --fail-on-stale
elif [ -f "$ROOT/dist/cli.js" ]; then
  node "$ROOT/dist/cli.js" scan "$ROOT" --fail-on-stale
else
  echo "docpilot: CLI not found (install docpilot or run npm run build); skipping" >&2
  exit 0
fi
