import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import { start, type Harness } from "../helpers/harness.js";

let h: Harness;
const allowed = mkdtempSync(join(tmpdir(), "aemcp-allowed-"));
beforeAll(async () => {
  h = await start({ AFTER_EFFECTS_MCP_ALLOWED_PATHS: allowed });
  await h.call("create_composition", { name: "Main" });
});
afterAll(async () => {
  await h.close();
  rmSync(allowed, { recursive: true, force: true });
});

it("keeps every path inside the allowed folders", async () => {
  const outside = `${allowed}-other`;
  mkdirSync(outside, { recursive: true });
  const media = join(outside, "a.mp4");
  writeFileSync(media, "x");
  const item = (await h.call("list_items")).items[0].id;
  const calls: [string, object][] = [
    ["create_project", { path: join(outside, "a.aep") }],
    ["open_project", { path: join(outside, "a.aep") }],
    ["save_project", { path: join(allowed, "..", "a.aep") }],
    ["import_files", { paths: [media] }],
    ["update_item", { id: item, path: media }],
    ["render_composition", { path: join(outside, "a.mp4"), outputModule: "H.264" }],
  ];
  for (const [name, args] of calls) await expect(h.call(name, args), name).rejects.toThrow("outside AFTER_EFFECTS_MCP_ALLOWED_PATHS");
  await expect(h.call("save_project", { path: "a.aep" })).rejects.toThrow("absolute");
  rmSync(outside, { recursive: true, force: true });
  await h.call("save_project", { path: join(allowed, "ok.aep") });
});

it("does not run code or commands that are not on the list", async () => {
  const { Bridge } = await import("../../src/after-effects/bridge.js");
  const bridge = new Bridge(h.bridgeDir, 3000);
  await expect(bridge.call("toString")).rejects.toThrow("Unknown command");
  for (const text of ["(function(){ throw 1 })()", '{"command":"status","params":evil()}', "{"]) {
    writeFileSync(join(h.bridgeDir, "requests", "000-evil.json"), text);
    await bridge.call("status");
    const answer = readFileSync(join(h.bridgeDir, "responses", "000-evil.json"), "utf8");
    expect(answer).toContain("BAD_REQUEST");
  }
});

it("cannot read files through a job id", async () => {
  await expect(h.call("job_status", { jobId: "../status" })).rejects.toThrow();
});
