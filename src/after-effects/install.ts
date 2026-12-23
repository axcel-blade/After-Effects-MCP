import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { copyFile, mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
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

const SETTING = "Preferences > Scripting & Expressions > Allow Scripts to Write Files and Access Network";
const SETTING_LINE = /^(\s*"Pref_SCRIPTING_FILE_NETWORK_SECURITY"\s*=\s*)"(\d+)"/m;

/** Whether After Effects is open. When that cannot be found out, the answer is yes, because nothing may be changed then. */
export async function isRunning(): Promise<boolean> {
  const run = promisify(execFile);
  try {
    if (process.platform === "win32") {
      const { stdout } = await run("tasklist", ["/FI", "IMAGENAME eq AfterFX.exe", "/FO", "CSV", "/NH"], { windowsHide: true });
      return /afterfx\.exe/i.test(stdout);
    }
    await run("pgrep", ["-f", "/Contents/MacOS/After Effects"]);
    return true;
  } catch (error) {
    // pgrep ends with 1 when it finds nothing.
    return process.platform === "win32" || (error as { code?: unknown }).code !== 1;
  }
}

/** Reads the file access setting of one After Effects version, and turns it on if asked. Undefined: the setting was not found. */
async function fileAccess(folder: string, turnOn: boolean): Promise<boolean | undefined> {
  const name = (await readdir(folder)).find((n) => /^Adobe After Effects [\d.]+ Prefs\.txt$/.test(n));
  if (!name) return undefined;
  const path = join(folder, name);
  // latin1 keeps every byte of the file as it is.
  const text = await readFile(path, "latin1");
  const value = SETTING_LINE.exec(text)?.[2];
  if (value === undefined) return undefined;
  if (value !== "0") return true;
  if (!turnOn) return false;
  await copyFile(path, `${path}.after-effects-mcp.bak`);
  await writeFile(`${path}.tmp`, text.replace(SETTING_LINE, '$1"1"'), "latin1");
  await rename(`${path}.tmp`, path);
  return true;
}

export interface InstallOptions {
  settings?: string;
  built?: string;
  /** Turn on the After Effects setting that lets scripts write files. Only with the user's consent: it applies to every script. */
  allowFileAccess?: boolean;
  running?: () => Promise<boolean>;
}

/** Copies the script to the startup folder of every After Effects version that has been started. Returns a message for the user. */
export async function installScript({ settings = settingsDir(), built, allowFileAccess = false, running = isRunning }: InstallOptions = {}): Promise<string> {
  const source = await buildScript(built);
  const versions = (existsSync(settings) ? await readdir(settings) : []).filter((name) => /^\d+\.\d+$/.test(name) && Number(name) >= 22);
  if (versions.length === 0) {
    return `After Effects 2022 or later has not been started on this computer yet. Start it once and run install-bridge again.\nOr run the script yourself with File > Scripts > Run Script File:\n${source}`;
  }
  // After Effects writes its preferences when it quits, which would undo a change made while it is open.
  const open = allowFileAccess && (await running());
  const targets = [];
  const off = [];
  for (const version of versions) {
    const target = join(settings, version, "Scripts", "Startup", SCRIPT_NAME);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, await readFile(source));
    targets.push(target);
    if (!(await fileAccess(join(settings, version), allowFileAccess && !open))) off.push(version);
  }
  const message = ["Installed the bridge script:", ...targets.map((t) => `  ${t}`)];
  if (off.length === 0) {
    message.push("Scripts are allowed to write files. Start After Effects, or restart it if it is open.");
  } else {
    if (open) message.push("After Effects is open, so its setting was not changed. Quit it and run install-bridge --allow-file-access again, or do it yourself:");
    message.push(`In After Effects ${off.join(", ")}, turn on ${SETTING}.`, "Then restart After Effects.");
  }
  return message.join("\n");
}
