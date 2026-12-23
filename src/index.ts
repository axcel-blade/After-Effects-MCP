#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadConfig, loadDotEnv } from "./config/index.js";
import { buildScript, installScript } from "./after-effects/install.js";
import { createServer, version } from "./server.js";

// stdout carries the MCP protocol, so messages go to stderr.
async function main(): Promise<void> {
  const command = process.argv[2];
  if (command === "--version") {
    process.stdout.write(`after-effects-mcp ${version}\n`);
    return;
  }
  if (command === "build-bridge") {
    console.error(`Built the bridge script: ${await buildScript()}`);
    return;
  }
  if (command === "install-bridge") {
    const options = process.argv.slice(3);
    const unknown = options.find((option) => option !== "--allow-file-access");
    if (unknown) throw new Error(`Unknown option "${unknown}". install-bridge knows --allow-file-access.`);
    console.error(await installScript({ allowFileAccess: options.length > 0 }));
    return;
  }
  if (command) throw new Error(`Unknown command "${command}". Run without arguments to start the server, or use install-bridge or build-bridge.`);
  loadDotEnv();
  await createServer(loadConfig()).connect(new StdioServerTransport());
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
