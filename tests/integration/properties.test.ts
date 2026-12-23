import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { app } from "../helpers/fake-after-effects.js";
import { start, type Harness } from "../helpers/harness.js";

let h: Harness;
beforeEach(async () => {
  h = await start();
  await h.call("create_composition", { name: "Main", background: "#FF0000" });
});
afterEach(() => h.close());

const POSITION = ["ADBE Transform Group", "ADBE Position"];
const add = (type: string, args: object = {}) => h.call("add_layer", { type, ...args });

describe("properties", () => {
  it("lists, reads and sets values", async () => {
    const { id } = await add("solid");
    const { properties } = await h.call("list_properties", { layerId: id, path: ["Transform"] });
    expect(properties[1]).toMatchObject({ name: "Position", path: POSITION, type: "threed_spatial" });
    const set = await h.call("set_properties", { changes: [{ layerId: id, path: ["Transform", "Opacity"], value: 50 }] });
    expect(set.properties[0].value).toBe(50);
    expect((await h.call("list_properties", { layerId: id, path: ["Transform"], onlyModified: true })).properties).toHaveLength(1);
    await expect(h.call("get_property", { layerId: id, path: ["Transform", "Nope"] })).rejects.toThrow("PROPERTY_NOT_FOUND");
    await expect(h.call("get_property", { layerId: id, path: ["Transform"] })).rejects.toThrow("is a group");
    await expect(h.call("set_properties", { changes: [{ layerId: id, path: POSITION, value: "left" }] })).rejects.toThrow("needs a number");
  });

  it("animates with eases that fit the property", async () => {
    const { id } = await add("solid");
    const SCALE = ["ADBE Transform Group", "ADBE Scale"];
    const keyframes = [{ time: 0, value: [0, 0, 100] }, { time: 1, value: [100, 100, 100], influence: 80 }, { time: 2, value: [50, 50, 100], interpolation: "hold" }];
    const scale = await h.call("set_keyframes", { layerId: id, path: SCALE, keyframes });
    expect(scale.keyframes.map((k: { out: string }) => k.out)).toEqual(["bezier", "bezier", "hold"]);
    await h.call("set_keyframes", { layerId: id, path: POSITION, keyframes: [{ time: 0, value: [0, 0] }] });
    expect((await h.call("delete_keyframes", { layerId: id, path: SCALE, times: [1.01] })).deleted).toBe(1);
    const replaced = await h.call("set_keyframes", { layerId: id, path: SCALE, keyframes: [{ time: 5, value: [1, 1, 1], interpolation: "linear" }], replace: true });
    expect(replaced.keyframes).toHaveLength(1);
    expect((await h.call("delete_keyframes", { layerId: id, path: SCALE })).deleted).toBe(1);
  });

  it("keeps the old expression when a new one is broken", async () => {
    const { id } = await add("solid");
    const target = { layerId: id, path: POSITION };
    expect((await h.call("set_expression", { ...target, expression: "wiggle(2, 30)" })).expression).toBe("wiggle(2, 30)");
    await expect(h.call("set_expression", { ...target, expression: "broken()" })).rejects.toThrow("EXPRESSION_ERROR: ReferenceError");
    expect((await h.call("get_property", target)).expression).toBe("wiggle(2, 30)");
    app.project.expressionEngine = "extendscript";
    await expect(h.call("set_expression", { ...target, expression: "time" })).rejects.toThrow("EXPRESSION_ENGINE");
    expect((await h.call("set_expression", { ...target, expression: "" })).expression).toBeUndefined();
  });

  it("applies, changes and removes effects", async () => {
    const { id } = await add("solid");
    expect((await h.call("list_effects")).effects).toHaveLength(1);
    const effect = await h.call("apply_effect", { layerId: id, effect: "ADBE Gaussian Blur 2", name: "Soft" });
    expect(effect).toMatchObject({ name: "Soft", path: ["ADBE Effect Parade", "#1"] });
    await expect(h.call("set_properties", { changes: [{ layerId: id, path: effect.properties[1].path, value: 1 }] })).rejects.toThrow("UNSUPPORTED");
    expect((await h.call("update_property", { layerId: id, path: effect.path, enabled: false })).enabled).toBe(false);
    await expect(h.call("remove_property", { layerId: id, path: POSITION })).rejects.toThrow("built-in");
    expect(await h.call("remove_property", { layerId: id, path: effect.path })).toEqual({ removed: "Soft" });
    await expect(h.call("apply_effect", { layerId: id, effect: "Nope" })).rejects.toThrow("EFFECT_NOT_FOUND");
  });

  it("manages markers on compositions and layers", async () => {
    const { id } = await add("solid");
    await h.call("add_markers", { markers: [{ time: 1, comment: "Beat", duration: 0.5 }, { time: 2 }] });
    expect((await h.call("list_markers")).markers).toEqual([{ time: 1, comment: "Beat", duration: 0.5 }, { time: 2, comment: "" }]);
    expect((await h.call("delete_markers", { times: [1] })).markers).toHaveLength(1);
    expect((await h.call("add_markers", { layerId: id, markers: [{ time: 3 }] })).markers).toHaveLength(1);
  });
});
