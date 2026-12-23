import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { app } from "../helpers/fake-after-effects.js";
import { start, type Harness } from "../helpers/harness.js";

let h: Harness;
let compId: number;
beforeEach(async () => {
  h = await start();
  compId = (await h.call("create_composition", { name: "Main", background: "#FF0000" })).id;
});
afterEach(() => h.close());

const file = (name: string) => {
  const path = join(h.home, name);
  writeFileSync(path, "x");
  return path;
};

describe("project", () => {
  it("reports the open composition", async () => {
    const status = await h.call("after_effects_status");
    expect(status).toMatchObject({ version: "27.0.1x1", project: null, openComposition: { name: "Main", background: [1, 0, 0] } });
  });

  it("creates, saves and opens projects, and keeps unsaved work", async () => {
    app.project.dirty = true;
    const path = join(h.home, "new", "film.aep");
    await expect(h.call("create_project", { path })).rejects.toThrow("UNSAVED_CHANGES");
    expect((await h.call("create_project", { path, discardChanges: true })).project).toContain("film.aep");
    await expect(h.call("save_project", { path })).rejects.toThrow("already exists");
    await h.call("save_project", { path, overwrite: true });
    expect((await h.call("open_project", { path })).project).toContain("film.aep");
    await expect(h.call("open_project", { path: file("notes.txt") })).rejects.toThrow("must end in .aep");
  });

  it("imports files, reports the ones that fail, and organizes items", async () => {
    const folder = await h.call("create_folder", { name: "Média 日本" });
    expect(folder.name).toBe("Média 日本");
    const { items, failed } = await h.call("import_files", { paths: [file("a.mp4"), file("b.bad")], folderId: folder.id });
    expect(items).toMatchObject([{ name: "a.mp4", type: "footage", folderId: folder.id }]);
    expect(failed).toHaveLength(1);
    await expect(h.call("import_files", { paths: [file("c.bad")] })).rejects.toThrow("IMPORT_FAILED");
    expect((await h.call("list_items", { folderId: folder.id })).total).toBe(1);
    expect((await h.call("list_items", { type: "composition", query: "MAI" })).items[0].id).toBe(compId);

    const moved = await h.call("update_item", { id: items[0].id, name: "Clip", folderId: 0, label: 3 });
    expect(moved).toMatchObject({ name: "Clip", label: 3 });
    expect(moved.folderId).toBeUndefined();
    await expect(h.call("update_item", { id: folder.id, folderId: folder.id })).rejects.toThrow("into itself");
  });

  it("deletes a folder and its contents once", async () => {
    const folder = await h.call("create_folder", { name: "Old" });
    const { items } = await h.call("import_files", { paths: [file("a.mp4")], folderId: folder.id });
    await expect(h.call("delete_items", { ids: [folder.id] })).rejects.toThrow();
    await h.call("delete_items", { ids: [folder.id, items[0].id], confirm: true });
    expect((await h.call("list_items")).total).toBe(1);
  });

  it("changes, copies and opens compositions", async () => {
    const changed = await h.call("update_composition", { width: 1280, height: 720, workArea: { start: 2, duration: 3 }, time: 1 });
    expect(changed).toMatchObject({ width: 1280, workArea: { start: 2, duration: 3 }, time: 1 });
    await expect(h.call("update_composition", { workArea: { start: 8, duration: 3 } })).rejects.toThrow("work area");
    const copy = await h.call("duplicate_composition", { name: "Copy" });
    await h.call("open_composition", { compId: copy.id });
    expect((await h.call("get_composition")).composition.name).toBe("Copy");
    app.project.activeItem = null;
    await expect(h.call("get_composition")).rejects.toThrow("NO_COMPOSITION");
    await expect(h.call("get_composition", { compId: 99999 })).rejects.toThrow("ITEM_NOT_FOUND");
  });
});
