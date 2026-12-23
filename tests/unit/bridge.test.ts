import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { Bridge } from "../../src/after-effects/bridge.js";
import { waitForPng } from "../../src/utils/png.js";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "aemcp-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const status = (fields: object) => writeFileSync(join(dir, "status.json"), JSON.stringify({ protocol: 1, time: Date.now() / 1000, ...fields }));

it("says when After Effects is not there, busy or on another version", async () => {
  const bridge = new Bridge(dir, 1000);
  await expect(bridge.call("status")).rejects.toMatchObject({ code: "NOT_CONNECTED" });
  status({ time: 1 });
  await expect(bridge.call("status")).rejects.toMatchObject({ code: "NOT_CONNECTED" });
  status({ protocol: 99 });
  await expect(bridge.call("status")).rejects.toMatchObject({ code: "VERSION_MISMATCH" });
  status({ busy: "rendering", time: 1 });
  await expect(bridge.call("status")).rejects.toMatchObject({ code: "BUSY" });
});

it("withdraws a request that never started, and says so when one did", async () => {
  status({});
  const bridge = new Bridge(dir, 300);
  await expect(bridge.call("status")).rejects.toMatchObject({ code: "TIMEOUT" });
  expect(readdirSync(join(dir, "requests"))).toEqual([]);
  const call = bridge.call("add_layer");
  const claim = setInterval(() => readdirSync(join(dir, "requests")).forEach((n) => n.endsWith(".json") && rmSync(join(dir, "requests", n))), 20);
  await expect(call).rejects.toMatchObject({ code: "OUTCOME_UNKNOWN" });
  clearInterval(claim);
});

it("writes requests that ExtendScript can evaluate", async () => {
  status({});
  const call = new Bridge(dir, 400).call("set_text", { text: "日本\u2028x" }).catch(() => {});
  await new Promise((r) => setTimeout(r, 150));
  const [name] = readdirSync(join(dir, "requests"));
  const text = readFileSync(join(dir, "requests", name!), "utf8");
  expect(text).toMatch(/^[\x20-\x7e]+$/);
  expect(JSON.parse(text).params.text).toBe("日本\u2028x");
  await call;
});

it("follows a job until its result is written", async () => {
  const bridge = new Bridge(dir, 1000);
  status({ busy: "rendering" });
  expect(await bridge.job("a", 0)).toBeUndefined();
  mkdirSync(join(dir, "jobs"));
  writeFileSync(join(dir, "jobs", "a.json"), '{"ok":true,"result":{"path":"x"}}');
  expect(await bridge.job("a", 0)).toEqual({ path: "x" });
  status({});
  await expect(bridge.job("b", 0)).rejects.toMatchObject({ code: "JOB_NOT_FOUND" });
});

it("waits for a PNG to be complete", async () => {
  const path = join(dir, "a.png");
  writeFileSync(path, "half");
  expect(await waitForPng(path, 60)).toBeUndefined();
  setTimeout(() => writeFileSync(path, Buffer.from("0000000049454e44ae426082", "hex")), 60);
  expect(await waitForPng(path, 2000)).toHaveLength(12);
});
