#!/usr/bin/env node
/**
 * Uses every tool of the built server in the running After Effects, in a new test project in a temporary folder.
 * Stops if the open project has unsaved changes.
 *   pnpm build && pnpm test:e2e C:/path/to/sample.mp4
 */
import { existsSync, mkdtempSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const ROOT = resolve(import.meta.dirname, "../..");
const media = process.argv[2] && resolve(process.argv[2]);
const dir = mkdtempSync(join(tmpdir(), "after-effects-mcp-live-"));
const client = new Client({ name: "live", version: "1" });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [resolve(ROOT, "dist/index.js")], cwd: ROOT }));

let failed = 0;
const used = new Set();
const note = (ok, text) => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${text}`);
};
const close = (a, b) => (Array.isArray(b) ? b.every((v, i) => close(a?.[i], v)) : typeof b === "number" ? Math.abs(a - b) < 0.01 : a === b);

/** Calls a tool. `check` looks at the result and returns true when it is right. */
async function run(name, args = {}, check = () => true) {
  used.add(name);
  const started = Date.now();
  const result = await client.callTool({ name, arguments: args });
  const text = result.content[0]?.text ?? "";
  const value = result.isError ? undefined : JSON.parse(text);
  let right = false;
  try {
    right = !result.isError && check(value, result.content);
  } catch {
    right = false;
  }
  note(right, `${name} (${Date.now() - started} ms)${right ? "" : `: ${text.slice(0, 600)}`}`);
  return value;
}

/** Calls a tool that must refuse. */
async function refuse(name, args, code) {
  const result = await client.callTool({ name, arguments: args });
  const text = result.content[0]?.text ?? "";
  note(result.isError && text.includes(code), `${name} refuses with ${code}${result.isError && text.includes(code) ? "" : `: ${text.slice(0, 300)}`}`);
}

async function frames(label, args) {
  await run("get_frames", args, (_, content) => {
    const images = content.filter((c) => c.type === "image");
    images.forEach((c, i) => writeFileSync(join(dir, `${label}-${i}.png`), Buffer.from(c.data, "base64")));
    return images.length === (args.times?.length ?? 1);
  });
}

const status = await run("after_effects_status");
if (!status || status.unsavedChanges) {
  console.log(status ? "The open project has unsaved changes. Save it first." : "After Effects is not connected.");
  await client.close();
  process.exit(1);
}
console.log(`     After Effects ${status.version}`);

const TRANSFORM = "ADBE Transform Group";
await run("create_project", { path: join(dir, "live.aep") }, (r) => r.project.endsWith("live.aep"));
const folder = await run("create_folder", { name: "Média 日本" }, (r) => r.name === "Média 日本");
const comp = await run("create_composition", { name: "Live", width: 1280, height: 720, frameRate: 25, duration: 6, background: "#102040" }, (r) => r.width === 1280 && r.frameRate === 25);
await run("update_composition", { motionBlur: true, workArea: { start: 1, duration: 3 }, time: 2 }, (r) => r.motionBlur && close(r.workArea.start, 1) && close(r.workArea.duration, 3) && close(r.time, 2));

let clip;
if (media) {
  const imported = await run("import_files", { paths: [media], folderId: folder.id }, (r) => r.items[0].folderId === folder.id && r.items[0].width > 0);
  const item = imported.items[0];
  await run("update_item", { id: item.id, name: "Sample", comment: "test", label: 5 }, (r) => r.name === "Sample" && r.comment === "test" && r.label === 5);
  await run("update_item", { id: item.id, path: media, frameRate: 25 }, (r) => close(r.frameRate, 25));
  clip = await run("add_layer", { type: "item", itemId: item.id, start: -5, scale: [100, 100] }, (r) => r.type === "footage" && close(r.start, -5));
} else console.log("     No media file given, so importing is not checked.");

const shape = await run("add_layer", { type: "shape", name: "Box" }, (r) => r.type === "shape");
const box = await run("add_shape", { layerId: shape.id, kind: "rectangle", size: [700, 180], roundness: 30, fill: "#E04040", stroke: "#FFFFFF", strokeWidth: 6, trimPaths: true, name: "Panel" }, (r) => r.name === "Panel" && r.properties.length > 5);
await run("add_shape", { layerId: shape.id, kind: "star", points: 6, radius: 60, innerRadius: 25, position: [-430, 0], rotation: 10, fill: "#FFD040" }, (r) => r.properties.some((p) => close(p.value, 60)));
await run("add_shape", { layerId: shape.id, kind: "ellipse", size: [90, 90], position: [430, 0], fill: "#40D080" });
await run("add_shape", { layerId: shape.id, kind: "polygon", points: 3, radius: 40, position: [0, 160], fill: "#40A0FF" });
await run("add_shape", { layerId: shape.id, kind: "path", path: { vertices: [[-300, -140], [0, -180], [300, -140]], closed: false }, stroke: "#FFFFFF", strokeWidth: 8 });
const end = box.properties.find((p) => p.path.at(-1) === "ADBE Vector Trim End");
await run("set_keyframes", { layerId: shape.id, path: end.path, keyframes: [{ time: 0, value: 0 }, { time: 1, value: 100, influence: 80 }] }, (r) => r.keyframes.length === 2 && r.keyframes[1].in === "bezier");

const text = await run("add_layer", { type: "text", text: "Hello\nAfter Effects", name: "Title", motionBlur: true }, (r) => r.text === "Hello\nAfter Effects" && r.motionBlur);
const bold = await run("list_fonts", { query: "arial", limit: 5 }, (r) => r.total > 0);
await run("set_text", { layerId: text.id, text: "Grüße 日本", font: bold.fonts[0].font, size: 90, color: "#FFFFFF", strokeColor: "#000000", strokeWidth: 3, tracking: 20, leading: 100, align: "center", centerAnchor: true }, (r) => r.text === "Grüße 日本" && r.font === bold.fonts[0].font && close(r.size, 90) && close(r.color, [1, 1, 1]) && r.bounds.width > 0);
await refuse("set_text", { layerId: text.id, font: "No-Such-Font" }, "FONT_NOT_FOUND");
await run("update_layers", { layers: [{ id: text.id, position: [640, 360], opacity: 90, in: 0.4, out: 5, blendingMode: "screen", label: 3 }] }, ({ layers: [l] }) => close(l.in, 0.4) && close(l.out, 5) && l.blendingMode === "screen");
await run("get_property", { layerId: text.id, path: [TRANSFORM, "ADBE Position"] }, (r) => close(r.value, [640, 360]));
await run("set_keyframes", { layerId: text.id, path: [TRANSFORM, "ADBE Position"], keyframes: [{ time: 0.5, value: [640, 600] }, { time: 1.5, value: [640, 360] }, { time: 2, value: [700, 360] }] }, (r) => r.keyframes.length === 3 && close(r.keyframes[0].value, [640, 600]));
await run("set_keyframes", { layerId: text.id, path: [TRANSFORM, "ADBE Scale"], keyframes: [{ time: 1, value: [100, 100] }, { time: 2, value: [120, 120], interpolation: "hold" }, { time: 3, value: [100, 100], interpolation: "linear" }] }, (r) => r.keyframes.map((k) => k.out).join() === "bezier,hold,linear");
await run("delete_keyframes", { layerId: text.id, path: [TRANSFORM, "ADBE Position"], times: [2] }, (r) => r.deleted === 1);
await refuse("update_layers", { layers: [{ id: text.id, position: [0, 0] }] }, "HAS_KEYFRAMES");
await run("set_expression", { layerId: text.id, path: [TRANSFORM, "ADBE Rotate Z"], expression: "wiggle(2, 5)" }, (r) => r.expression === "wiggle(2, 5)");
await refuse("set_expression", { layerId: text.id, path: [TRANSFORM, "ADBE Rotate Z"], expression: "nothing.here" }, "EXPRESSION_ERROR");
await run("get_property", { layerId: text.id, path: [TRANSFORM, "ADBE Rotate Z"], time: 1.3 }, (r) => r.expression === "wiggle(2, 5)" && r.valueAtTime !== 0);

const solid = await run("add_layer", { type: "solid", color: "#8040C0", width: 400, height: 300, name: "Solid", position: [1050, 160] }, (r) => r.type === "solid");
const mask = await run("add_mask", { layerId: solid.id, kind: "ellipse", center: [200, 150], size: [300, 200], feather: 20, name: "Oval" }, (r) => r.name === "Oval");
await run("add_mask", { layerId: solid.id, kind: "rectangle", center: [200, 150], size: [60, 60], mode: "subtract" });
await run("get_property", { layerId: solid.id, path: [...mask.path, "ADBE Mask Shape"] }, (r) => r.value.vertices.length === 4 && close(r.value.vertices[0], [200, 50]));
await run("list_effects", { query: "gaussian" }, (r) => r.effects.some((e) => e.matchName === "ADBE Gaussian Blur 2"));
// Hue/Saturation has a property that scripts cannot read.
const hue = await run("apply_effect", { layerId: solid.id, effect: "ADBE HUE SATURATION" }, (r) => r.properties.length > 5);
await run("remove_property", { layerId: solid.id, path: hue.path });
const blur = await run("apply_effect", { layerId: solid.id, effect: "ADBE Gaussian Blur 2", name: "Soft" }, (r) => r.name === "Soft" && r.properties.length > 0);
await run("set_properties", { changes: [{ layerId: solid.id, path: blur.properties[0].path, value: 12 }, { layerId: solid.id, path: [TRANSFORM, "ADBE Opacity"], value: 70 }] }, (r) => close(r.properties[0].value, 12) && close(r.properties[1].value, 70));
await run("update_property", { layerId: solid.id, path: blur.path, enabled: false, name: "Off" }, (r) => r.enabled === false && r.name === "Off");
await run("list_properties", { layerId: solid.id, onlyModified: true, depth: 4 }, (r) => r.properties.length > 3);
await run("remove_property", { layerId: solid.id, path: blur.path }, (r) => r.removed === "Off");
await refuse("remove_property", { layerId: solid.id, path: [TRANSFORM] }, "built-in");

const nul = await run("add_layer", { type: "null", name: "Control" }, (r) => r.type === "null");
const camera = await run("add_layer", { type: "camera" }, (r) => r.type === "camera");
const light = await run("add_layer", { type: "light" }, (r) => r.type === "light");
const adjust = await run("add_layer", { type: "adjustment" }, (r) => r.type === "adjustment");
await run("update_layers", { layers: [{ id: solid.id, parentId: nul.id, index: 1, locked: true, shy: true }, { id: nul.id, enabled: false }] }, ({ layers: [a, b] }) => a.parentId === nul.id && a.index === 1 && a.locked && a.shy && b.enabled === false);
await refuse("delete_layers", { ids: [solid.id] }, "LOCKED");
await run("update_layers", { layers: [{ id: solid.id, locked: false, parentId: null, index: 5 }] }, ({ layers: [a] }) => !a.parentId && a.index === 5);
if (clip) {
  await run("update_layers", { layers: [{ id: clip.id, trackMatte: { layerId: shape.id, type: "alpha" }, stretch: 200 }] }, ({ layers: [a] }) => a.trackMatte.layerId === shape.id && a.stretch === 200);
  await run("update_layers", { layers: [{ id: clip.id, trackMatte: null, stretch: 100 }] }, ({ layers: [a] }) => !a.trackMatte);
  await run("update_layers", { layers: [{ id: clip.id, start: -5, in: 0, out: 6 }, { id: shape.id, enabled: true }] }, ({ layers: [a] }) => close(a.out, 6));
}
await run("delete_layers", { ids: [camera.id, light.id, adjust.id, nul.id] }, (r) => r.deleted.length === 4);
await run("duplicate_layers", { ids: [solid.id] }, (r) => r.layers[0].id !== solid.id && r.layers[0].name.startsWith("Solid"));
await run("split_layer", { id: solid.id, time: 3 }, (r) => close(r.layers[0].out, 3) && close(r.layers[1].in, 3) && close(r.layers[1].out, 6));
await run("update_layers", { layers: [{ id: solid.id, in: 1 }] }, ({ layers: [a] }) => close(a.in, 1) && close(a.out, 3));

await run("add_markers", { markers: [{ time: 1, comment: "Beat", duration: 0.4, label: 2 }, { time: 3, comment: "Ende ü" }] }, (r) => r.markers.length === 2 && close(r.markers[0].duration, 0.4));
await run("add_markers", { layerId: text.id, markers: [{ time: 1.2, comment: "Layer" }] }, (r) => close(r.markers[0].time, 1.2));
await run("delete_markers", { times: [1] }, (r) => r.markers.length === 1);
await run("list_markers", {}, (r) => r.markers[0].comment === "Ende ü");

const listed = await run("get_composition", {}, (r) => r.layers.length >= 5 && r.composition.id === comp.id);
await frames("comp", { times: [0.5, 1.5, 4], size: 640 });
await frames("full", { size: 1280 });

const copy = await run("duplicate_composition", { name: "Copy" }, (r) => r.name === "Copy" && r.layers === listed.layers.length);
await run("open_composition", { compId: copy.id }, (r) => r.id === copy.id);
const inCopy = await run("get_composition", {}, (r) => r.composition.name === "Copy");
await run("precompose_layers", { ids: inCopy.layers.slice(0, 2).map((l) => l.id), name: "Nested" }, (r) => r.composition.layers === 2 && r.layer.type === "composition");
await run("duplicate_layers", { ids: [text.id], compId: copy.id }, (r) => r.layers[0].text === "Grüße 日本");
await run("delete_items", { ids: [copy.id], confirm: true }, (r) => r.deleted[0] === "Copy");
await run("open_composition", { compId: comp.id });
await run("list_items", { type: "composition" }, (r) => r.items.map((i) => i.name).sort().join() === "Live,Nested");

const templates = await run("list_render_templates", {}, (r) => r.outputModules.length > 0 && r.renderSettings.length > 0);
const h264 = templates.outputModules.find((t) => /^H\.264/.test(t));
const video = join(dir, h264 ? "out.mp4" : "out.avi");
const module = h264 ?? templates.outputModules.find((t) => /lossless/i.test(t)) ?? templates.outputModules[0];
const rendered = (r) => r.status === "running" || (existsSync(r.path) && statSync(r.path).size > 1000);
let render = await run("render_composition", { path: video, outputModule: module, range: { start: 0, duration: 4 } }, rendered);
while (render?.status === "running") render = await run("job_status", { jobId: render.jobId, wait: 20 }, rendered);
await run("render_composition", { path: video, outputModule: module, range: { start: 0, duration: 1 }, overwrite: true }, rendered);
await refuse("render_composition", { path: video, outputModule: module }, "already exists");
await refuse("render_composition", { path: join(dir, "x.mp4"), outputModule: "No such template" }, "list_render_templates");
await refuse("job_status", { jobId: "none" }, "JOB_NOT_FOUND");

await refuse("open_project", { path: join(dir, "live.aep") }, "UNSAVED_CHANGES");
await run("save_project", {}, (r) => r.project.endsWith("live.aep"));
await run("save_project", { path: join(dir, "second.aep") }, (r) => r.project.endsWith("second.aep"));
await run("open_project", { path: join(dir, "live.aep") }, (r) => r.items > 3 && !r.unsavedChanges);
await run("list_items", { query: "live" }, (r) => r.items[0].id === comp.id);
await run("get_composition", { compId: comp.id }, (r) => r.layers.some((l) => l.id === text.id));

const { tools } = await client.listTools();
const missed = tools.map((t) => t.name).filter((name) => !used.has(name) && !(name === "import_files" && !media) && name !== "job_status");
note(missed.length === 0, `every tool was used${missed.length ? `, except ${missed.join(", ")}` : ""}`);
await client.close();
console.log(`${failed ? `${failed} failed` : "All passed"}. Files: ${dir}`);
process.exitCode = failed ? 1 : 0;
