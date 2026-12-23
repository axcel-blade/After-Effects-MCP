import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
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
  const message = await installScript(dir, join(dir, "built.jsx"));
  const target = (v: string) => join(dir, v, "Scripts", "Startup", SCRIPT_NAME);
  expect([target("24.0"), target("27.0"), target("18.4"), target("Logs")].map(existsSync)).toEqual([true, true, false, false]);
  expect(readFileSync(target("27.0"), "utf8")).toContain("commands.status");
  expect(message).toContain("Allow Scripts to Write Files");
});

it("explains what to do when After Effects was never started", async () => {
  expect(await installScript(join(dir, "none"), join(dir, "built.jsx"))).toContain("Run Script File");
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
