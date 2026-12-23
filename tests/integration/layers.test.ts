import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { start, type Harness } from "../helpers/harness.js";

let h: Harness;
beforeEach(async () => {
  h = await start();
  await h.call("create_composition", { name: "Main", background: "#FF0000" });
});
afterEach(() => h.close());

const POSITION = ["ADBE Transform Group", "ADBE Position"];
const add = (type: string, args: object = {}) => h.call("add_layer", { type, ...args });
const file = (name: string) => {
  const path = join(h.home, name);
  writeFileSync(path, "x");
  return path;
};

describe("layers", () => {
  it("adds every type of layer", async () => {
    const { items } = await h.call("import_files", { paths: [file("a.mp4")] });
    expect((await add("item", { itemId: items[0].id })).type).toBe("footage");
    for (const type of ["shape", "solid", "adjustment", "null", "camera", "light"]) expect((await add(type)).type).toBe(type);
    expect(await add("text", { text: "Hello\nworld", position: [100, 50], opacity: 40 })).toMatchObject({ type: "text", text: "Hello\nworld", index: 1 });
    await expect(add("item")).rejects.toThrow("itemId");
    expect((await h.call("get_composition")).layers).toHaveLength(8);
  });

  it("updates layers and respects locks and keyframes", async () => {
    const [a, b] = [await add("solid", { name: "A" }), await add("null", { name: "B" })];
    const { layers } = await h.call("update_layers", {
      layers: [{ id: a.id, index: 1, parentId: b.id, blendingMode: "screen", in: 1, out: 4, trackMatte: { layerId: b.id }, locked: true }],
    });
    expect(layers[0]).toMatchObject({ index: 1, parentId: b.id, blendingMode: "screen", in: 1, out: 4, locked: true, trackMatte: { type: "alpha", layerId: b.id } });
    await expect(h.call("update_layers", { layers: [{ id: a.id, name: "X" }] })).rejects.toThrow("LOCKED");
    await expect(h.call("delete_layers", { ids: [a.id] })).rejects.toThrow("LOCKED");
    const freed = await h.call("update_layers", { layers: [{ id: a.id, locked: false, parentId: null, trackMatte: null }] });
    expect(freed.layers[0].parentId).toBeUndefined();
    await expect(h.call("update_layers", { layers: [{ id: a.id, parentId: a.id }] })).rejects.toThrow("itself");

    await h.call("set_keyframes", { layerId: a.id, path: POSITION, keyframes: [{ time: 0, value: [0, 0] }] });
    await expect(h.call("update_layers", { layers: [{ id: a.id, position: [5, 5] }] })).rejects.toThrow("HAS_KEYFRAMES");
  });

  it("duplicates, splits, precomposes and deletes", async () => {
    const a = await add("solid", { name: "A" });
    const { layers } = await h.call("split_layer", { id: a.id, time: 4 });
    expect(layers.map((l: { in: number; out: number }) => [l.in, l.out])).toEqual([[0, 4], [4, 10]]);
    await expect(h.call("split_layer", { id: a.id, time: 9 })).rejects.toThrow("inside the layer");
    expect((await h.call("update_layers", { layers: [{ id: layers[1].id, in: 5 }] })).layers[0]).toMatchObject({ in: 5, out: 10 });
    await expect(h.call("update_layers", { layers: [{ id: layers[1].id, in: 11 }] })).rejects.toThrow("before out");
    await h.call("update_layers", { layers: [{ id: layers[1].id, in: 4 }] });

    const other = await h.call("create_composition", { name: "Other" });
    expect((await h.call("duplicate_layers", { ids: [a.id], compId: other.id })).layers[0].index).toBe(1);
    expect((await h.call("duplicate_layers", { ids: [a.id] })).layers[0].id).not.toBe(a.id);

    const nested = await h.call("precompose_layers", { ids: layers.map((l: { id: number }) => l.id), name: "Nested" });
    expect(nested).toMatchObject({ composition: { name: "Nested", layers: 2 }, layer: { type: "composition" } });
    expect(await h.call("delete_layers", { ids: [nested.layer.id] })).toEqual({ deleted: ["Nested"] });
    await expect(h.call("delete_layers", { ids: [nested.layer.id] })).rejects.toThrow("LAYER_NOT_FOUND");
  });

  it("styles text and finds fonts", async () => {
    const { id } = await add("text", { text: "Hi" });
    const styled = await h.call("set_text", { layerId: id, text: "Hello", font: "Arial-BoldMT", size: 90, color: "#00FF00", strokeColor: "#000000", align: "center", centerAnchor: true });
    expect(styled).toMatchObject({ text: "Hello", font: "Arial-BoldMT", size: 90, color: [0, 1, 0], strokeWidth: 2, bounds: { width: 200 } });
    await h.call("set_text", { layerId: id, tracking: 160 });
    const next = await add("text", { text: "Plain" });
    expect(await h.call("set_text", { layerId: next.id, text: "Plain" })).toMatchObject({ font: "ArialMT", size: 36, tracking: 0, color: [1, 1, 1] });
    await expect(h.call("set_text", { layerId: id, font: "Nope" })).rejects.toThrow("FONT_NOT_FOUND");
    expect((await h.call("list_fonts", { query: "bold" })).fonts).toEqual([{ font: "Arial-BoldMT", family: "Arial", style: "Bold" }]);
  });

  it("draws shapes and masks", async () => {
    const { id } = await add("shape");
    const box = await h.call("add_shape", { layerId: id, kind: "rectangle", size: [300, 100], roundness: 20, fill: "#0000FF", stroke: "#FFFFFF", trimPaths: true, name: "Box" });
    expect(box.path).toEqual(["ADBE Root Vectors Group", "#1"]);
    const size = box.properties.find((p: { name: string }) => p.name === "Size");
    expect(size.value).toEqual([300, 100]);
    expect((await h.call("get_property", { layerId: id, path: size.path })).value).toEqual([300, 100]);
    for (const shape of [{ kind: "star", radius: 50 }, { kind: "ellipse", size: [10, 10] }, { kind: "path", path: { vertices: [[0, 0], [10, 10]], closed: false } }]) {
      await h.call("add_shape", { layerId: id, fill: "#FFFFFF", ...shape });
    }
    await expect(h.call("add_shape", { layerId: id, kind: "star", fill: "#FFFFFF" })).rejects.toThrow("needs a radius");
    await expect(h.call("add_shape", { layerId: id, kind: "ellipse", size: [1, 1] })).rejects.toThrow("invisible");

    const solid = await add("solid");
    const mask = await h.call("add_mask", { layerId: solid.id, kind: "ellipse", center: [100, 100], size: [50, 50], feather: 10 });
    const path = await h.call("get_property", { layerId: solid.id, path: [...mask.path, "ADBE Mask Shape"] });
    expect(path.value.vertices).toEqual([[100, 75], [125, 100], [100, 125], [75, 100]]);
    await expect(h.call("add_shape", { layerId: solid.id, kind: "ellipse", size: [1, 1], fill: "#FFFFFF" })).rejects.toThrow("not a shape layer");
  });
});
