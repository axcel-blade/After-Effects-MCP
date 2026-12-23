import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { vi } from "vitest";
import { buildScript } from "../../src/after-effects/install.js";
import { loadConfig, type Config } from "../../src/config/index.js";
import { createServer } from "../../src/server.js";
import { startAfterEffects } from "./fake-after-effects.js";

export interface Harness {
  home: string;
  bridgeDir: string;
  client: Client;
  /** Calls a tool and returns its JSON. Throws the tool's error text. */
  call: (name: string, args?: object) => Promise<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  rerunScript: () => void;
  close: () => Promise<void>;
}

/** MCP client, real server, the real bridge script and a simulated After Effects. */
export async function start(env: NodeJS.ProcessEnv = {}): Promise<Harness> {
  const home = mkdtempSync(join(tmpdir(), "aemcp-"));
  const script = readFileSync(await buildScript(join(home, "bridge.jsx")), "utf8");
  const ae = startAfterEffects(script, home.replaceAll("\\", "/"));
  const bridgeDir = join(home, ".after-effects-mcp", "bridge");
  // A slow computer can take longer to start the script than the server waits for it.
  await vi.waitFor(() => existsSync(join(bridgeDir, "status.json")) || Promise.reject(new Error("not started")), { timeout: 5000, interval: 10 });

  const config: Config = { ...loadConfig(env), bridgeDir, timeoutMs: 10_000 };
  const client = new Client({ name: "test", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([createServer(config).connect(a), client.connect(b)]);

  return {
    home, bridgeDir, client, rerunScript: ae.rerun,
    call: async (name, args = {}) => {
      const result = await client.callTool({ name, arguments: args as Record<string, unknown> });
      const [first] = result.content as { type: string; text: string }[];
      if (result.isError) throw new Error(first!.text);
      return JSON.parse(first!.text);
    },
    close: async () => {
      ae.stop();
      await client.close();
      rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    },
  };
}
