import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { PROJECT_ROOT } from "../config/index.js";

export const SCRIPTS_DIR = join(PROJECT_ROOT, "after-effects-scripts");
export const SCRIPT_NAME = "after-effects-mcp.jsx";
const BUILT_SCRIPT = join(PROJECT_ROOT, "dist", SCRIPT_NAME);
const FILES = ["common.jsx", "project.jsx", "layers.jsx", "properties.jsx", "output.jsx", "bridge.jsx"];

/** Joins the script files into one, inside a function so that nothing leaks into After Effects' global names. */
export async function buildScript(target = BUILT_SCRIPT): Promise<string> {
  const parts = await Promise.all(FILES.map((name) => readFile(join(SCRIPTS_DIR, name), "utf8")));
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, `// After Effects MCP bridge. Built from after-effects-scripts/; do not edit.\n(function () {\nvar commands = {};\n${parts.join("\n")}})();\n`);
  return target;
}

/** Where After Effects keeps a settings folder for each version, such as "27.0". */
export function settingsDir(): string {
  return process.platform === "win32"
    ? join(process.env.APPDATA ?? join(homedir(), "AppData", "Roaming"), "Adobe", "After Effects")
    : join(homedir(), "Library", "Preferences", "Adobe", "After Effects");
}

/** Copies the script to the startup folder of every After Effects version that has been started. Returns a message for the user. */
export async function installScript(settings = settingsDir(), built?: string): Promise<string> {
  const source = await buildScript(built);
  const versions = (existsSync(settings) ? await readdir(settings) : []).filter((name) => /^\d+\.\d+$/.test(name) && Number(name) >= 22);
  if (versions.length === 0) {
    return `After Effects 2022 or later has not been started on this computer yet. Start it once and run install-bridge again.\nOr run the script yourself with File > Scripts > Run Script File:\n${source}`;
  }
  const targets = [];
  for (const version of versions) {
    const target = join(settings, version, "Scripts", "Startup", SCRIPT_NAME);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, await readFile(source));
    targets.push(target);
  }
  return [
    "Installed the bridge script:",
    ...targets.map((t) => `  ${t}`),
    "In After Effects, turn on Preferences > Scripting & Expressions > Allow Scripts to Write Files and Access Network.",
    "Then restart After Effects.",
  ].join("\n");
}
