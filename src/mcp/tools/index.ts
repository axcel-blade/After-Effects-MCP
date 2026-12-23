import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Bridge } from "../../after-effects/bridge.js";
import type { Config } from "../../config/index.js";
import { layerTools } from "./layers.js";
import { outputTools } from "./output.js";
import { projectTools } from "./project.js";
import { propertyTools } from "./properties.js";
import { toolDefiner } from "./registry.js";

export function registerTools(server: McpServer, bridge: Bridge, config: Config): void {
  const context = { tool: toolDefiner(server), bridge, config };
  projectTools(context);
  layerTools(context);
  propertyTools(context);
  outputTools(context);
}
