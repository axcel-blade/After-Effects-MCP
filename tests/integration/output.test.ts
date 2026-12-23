import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { app, faults } from "../helpers/fake-after-effects.js";
import { start, type Harness } from "../helpers/harness.js";

let h: Harness;
beforeEach(async () => {
  h = await start();
  await h.call("create_composition", { name: "Main", background: "#FF0000" });
});
afterEach(() => h.close());

const add = (type: string, args: object = {}) => h.call("add_layer", { type, ...args });

describe("output", () => {
  it("returns frames at a smaller size and restores the resolution", async () => {
    const result = await h.client.callTool({ name: "get_frames", arguments: { times: [0, 99], size: 480 } });
    const content = result.content as { type: string; text?: string; mimeType?: string }[];
    expect(content.map((c) => c.type)).toEqual(["text", "text", "image", "text"]);
    expect(content[3]!.text).toContain("After the end");
    expect(faults.frameFactors).toEqual([4]);
    expect(app.project.activeItem.resolutionFactor).toEqual([1, 1]);
    expect(readdirSync(join(h.bridgeDir, "previews"))).toEqual([]);
  });

  it("renders only its own composition and cleans up", async () => {
    app.project.renderQueue.items.add({ name: "User's own", duration: 1 });
    const path = join(h.home, "out.mp4");
    expect((await h.call("list_render_templates")).outputModules).toEqual(["H.264"]);
    const done = await h.call("render_composition", { path, outputModule: "H.264", range: { start: 1, duration: 2 } });
    expect(done).toMatchObject({ status: "done" });
    expect(existsSync(path)).toBe(true);
    expect(faults.rendered).toEqual(["Main"]);
    expect(app.project.renderQueue.list.map((i: { render: boolean }) => i.render)).toEqual([true]);
    await expect(h.call("render_composition", { path, outputModule: "H.264" })).rejects.toThrow("already exists");
    await expect(h.call("render_composition", { path, outputModule: "Nope", overwrite: true })).rejects.toThrow("list_render_templates");
    expect(app.project.renderQueue.list).toHaveLength(1);
  });

  it("reports a stopped render and unknown jobs", async () => {
    faults.stopRender = true;
    await expect(h.call("render_composition", { path: join(h.home, "x.mp4"), outputModule: "H.264" })).rejects.toThrow("RENDER_FAILED");
    await expect(h.call("job_status", { jobId: "nope" })).rejects.toThrow("JOB_NOT_FOUND");
  });
});

it("makes each change one undo step and always closes it", async () => {
  faults.undo.length = 0;
  await add("null");
  await expect(h.call("delete_layers", { ids: [99999] })).rejects.toThrow();
  await h.call("get_composition");
  expect(faults.undo).toEqual(["After Effects MCP: add layer", "After Effects MCP: delete layers"]);
  expect(faults.openGroups).toBe(0);
});

it("replaces its loop when the script runs again", async () => {
  h.rerunScript();
  expect((await h.call("after_effects_status")).version).toBe("27.0.1x1");
});
