import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { installScript, SCRIPT_NAME, SCRIPTS_DIR } from "../../src/after-effects/install.js";
import { BLENDING_MODES } from "../../src/mcp/tools/layers.js";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "aemcp-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

it("installs the script for every supported version", async () => {
  for (const name of ["18.4", "24.0", "27.0", "Logs"]) mkdirSync(join(dir, name));
  const message = await installScript({ settings: dir, built: join(dir, "built.jsx") });
  const target = (v: string) => join(dir, v, "Scripts", "Startup", SCRIPT_NAME);
  expect([target("24.0"), target("27.0"), target("18.4"), target("Logs")].map(existsSync)).toEqual([true, true, false, false]);
  expect(readFileSync(target("27.0"), "utf8")).toContain("commands.status");
  expect(message).toContain("Allow Scripts to Write Files");
});

it("explains what to do when After Effects was never started", async () => {
  expect(await installScript({ settings: join(dir, "none"), built: join(dir, "built.jsx") })).toContain("Run Script File");
});

it("offers the blending modes that the script knows", () => {
  const source = /BLENDING_MODES = \[([^\]]+)\]/.exec(readFileSync(join(SCRIPTS_DIR, "common.jsx"), "utf8"))![1]!;
  expect([...source.matchAll(/"(\w+)"/g)].map((m) => m[1]!.toLowerCase())).toEqual([...BLENDING_MODES]);
});

it("escapes / inside brackets, where ExtendScript would end the regular expression", () => {
  for (const name of readdirSync(SCRIPTS_DIR)) {
    const patterns = readFileSync(join(SCRIPTS_DIR, name), "utf8").matchAll(/(?:\(|return |, )\/((?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+)\/[gim]*[,.)]/g);
    for (const [, pattern] of patterns) {
      for (const [set] of pattern!.matchAll(/\[(?:\\.|[^\]\\])*\]/g)) expect(set.replace(/\\./g, ""), `${name}: ${pattern}`).not.toContain("/");
    }
  }
});

it("turns on file access only when asked and After Effects is closed, and changes nothing else", async () => {
  mkdirSync(join(dir, "27.0"));
  const path = join(dir, "27.0", "Adobe After Effects 27.0 Prefs.txt");
  const prefs = (value: number) => Buffer.from(`["Main Pref Section v2"]\r\n\t"Before" = "\xe9"\r\n\t"Pref_SCRIPTING_FILE_NETWORK_SECURITY" = "${value}"\r\n\t"After" = "0"\r\n`, "latin1");
  const install = (allowFileAccess: boolean, open: boolean) =>
    installScript({ settings: dir, built: join(dir, "built.jsx"), allowFileAccess, running: () => Promise.resolve(open) });
  writeFileSync(path, prefs(0));

  expect(await install(false, false)).toContain("turn on Preferences");
  expect(await install(true, true)).toContain("After Effects is open");
  expect(readFileSync(path)).toEqual(prefs(0));

  expect(await install(true, false)).toContain("Scripts are allowed to write files");
  expect(readFileSync(path)).toEqual(prefs(1));
  expect(readFileSync(`${path}.after-effects-mcp.bak`)).toEqual(prefs(0));
  expect(await install(false, true)).toContain("Scripts are allowed to write files");
});
