#!/usr/bin/env bash
# Checks the runtime, After Effects, the bridge script and the connection.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

echo "Node.js: $(node -v 2>/dev/null || echo 'not found')"
echo "pnpm: $(pnpm -v 2>/dev/null || echo 'not found (run: corepack enable)')"
if [[ -f "$ROOT/dist/index.js" ]]; then echo "Server: built"; else echo "Server: not built (run: pnpm build)"; fi

APPS=(/Applications/Adobe\ After\ Effects*/Adobe\ After\ Effects*.app)
if [[ -d "${APPS[0]}" ]]; then printf 'After Effects: %s\n' "${APPS[@]}"; else echo "After Effects: not found in /Applications"; fi
if pgrep -f "MacOS/After Effects" >/dev/null; then echo "After Effects: running"; else echo "After Effects: not running"; fi

SCRIPTS=("$HOME/Library/Preferences/Adobe/After Effects"/*/Scripts/Startup/after-effects-mcp.jsx)
if [[ -f "${SCRIPTS[0]}" ]]; then printf 'Bridge script: %s\n' "${SCRIPTS[@]}"; else echo "Bridge script: not installed (run: pnpm install-bridge)"; fi

STATUS="$HOME/.after-effects-mcp/bridge/status.json"
SETTING="Preferences > Scripting & Expressions > Allow Scripts to Write Files and Access Network"
if [[ ! -f "$STATUS" ]]; then
  echo "Connection: the script has never run. Install it, turn on $SETTING, and restart After Effects."
elif node -e 'const s = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")); process.exit(Date.now() / 1000 - s.time < 15 ? 0 : 1)' "$STATUS"; then
  echo "Connection: ok"
else
  echo "Connection: no recent sign of the script. Start After Effects and close any dialog in it."
fi
