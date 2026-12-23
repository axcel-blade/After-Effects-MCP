#!/usr/bin/env bash
# Installs dependencies, builds the server, installs the bridge script and prints the MCP client configuration.
#   ./scripts/install.sh [--no-bridge | --allow-file-access]
set -euo pipefail
cd "$(dirname "$0")/.."

command -v node >/dev/null || { echo "Node.js 20.12+ is required: https://nodejs.org" >&2; exit 1; }
command -v pnpm >/dev/null || { echo "pnpm is required: run 'corepack enable' or see https://pnpm.io/installation" >&2; exit 1; }

pnpm install --frozen-lockfile
pnpm build
case "${1:-}" in
  --no-bridge) ;;
  --allow-file-access) pnpm install-bridge --allow-file-access ;;
  "") pnpm install-bridge ;;
  *) echo "Unknown option: $1" >&2; exit 2 ;;
esac

echo
echo "Add this to your MCP client config, such as ~/Library/Application Support/Claude/claude_desktop_config.json:"
node -p 'JSON.stringify({ mcpServers: { "after-effects": { command: "node", args: [process.argv[1]] } } }, null, 2)' "$PWD/dist/index.js"
echo "Restart After Effects, then run ./scripts/diagnostics.sh to check the connection."
