#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${1:-/tmp/tacitus-capsule-demo-$(date +%s)}"
echo "=== second-brain capsule demo ==="
echo "repository: $ROOT"
echo "output: $OUT"
python3 "$ROOT/scripts/check-capsule-release.py" "$OUT"
echo
echo "=== success receipt ==="
echo "ok=true"
echo "advantage=portable capsule create/validate/inspect without full EdgeQuake MVP"
echo "next: read docs/ADVANTAGE.md and docs/tacitus/LOCAL_CAPSULE_RELEASE.md"
