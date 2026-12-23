/**
 * A small stand-in for After Effects' scripting objects, enough to run the bridge script's real source.
 * It copies the rules the script has to respect, such as "setValue fails on an animated property".
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { createContext, runInContext } from "node:vm";

/* eslint-disable @typescript-eslint/no-explicit-any */

const enumOf = (names: string[], from: number) => Object.fromEntries(names.map((n, i) => [n, from + i]));

export const PropertyType = enumOf(["PROPERTY", "INDEXED_GROUP", "NAMED_GROUP"], 6212);
const PropertyValueType = enumOf(
  ["NO_VALUE", "ThreeD_SPATIAL", "ThreeD", "TwoD_SPATIAL", "TwoD", "OneD", "COLOR", "CUSTOM_VALUE", "MARKER", "LAYER_INDEX", "MASK_INDEX", "SHAPE", "TEXT_DOCUMENT"],
  6412,
);
const KeyframeInterpolationType = enumOf(["LINEAR", "BEZIER", "HOLD"], 6612);
const RQItemStatus = enumOf(["QUEUED", "DONE", "USER_STOPPED", "ERR_STOPPED"], 3013);
const BlendingMode = enumOf(["NORMAL", "ADD", "MULTIPLY", "SCREEN", "OVERLAY"], 5212);
const TrackMatteType = enumOf(["ALPHA", "ALPHA_INVERTED", "LUMA", "LUMA_INVERTED", "NO_TRACK_MATTE"], 5012);
const MaskMode = enumOf(["NONE", "ADD", "SUBTRACT", "INTERSECT", "LIGHTEN", "DARKEN", "DIFFERENCE"], 6812);
const ParagraphJustification = enumOf(["LEFT_JUSTIFY", "RIGHT_JUSTIFY", "CENTER_JUSTIFY"], 7412);

class FakeFile {
  encoding = "";
  private mode = "";
  private buffer = "";
  fsName: string;
  constructor(path: string) {
    this.fsName = path.replaceAll("\\", "/");
  }
  get name() {
    return basename(this.fsName);
  }
  get exists() {
    return existsSync(this.fsName);
  }
  open(mode: string) {
    this.mode = mode;
    this.buffer = "";
    return mode === "w" || this.exists;
  }
  read = () => readFileSync(this.fsName, "utf8");
  write(text: string) {
    this.buffer += text;
    return true;
  }
  close() {
    if (this.mode === "w") writeFileSync(this.fsName, this.buffer);
    return true;
  }
  remove() {
    try {
      rmSync(this.fsName);
      return true;
    } catch {
      return false;
    }
  }
  rename(name: string) {
    renameSync(this.fsName, join(dirname(this.fsName), name));
    return true;
  }
}

class FakeFolder {
  constructor(readonly fsName: string) {}
  get exists() {
    return existsSync(this.fsName);
  }
  create() {
    mkdirSync(this.fsName, { recursive: true });
    return true;
  }
  getFiles = (mask: string) => readdirSync(this.fsName).filter((n) => n.endsWith(mask.slice(1))).map((n) => new FakeFile(join(this.fsName, n)));
}

class Shape {
  vertices: number[][] = [];
  inTangents: number[][] = [];
  outTangents: number[][] = [];
  closed = true;
}
class MarkerValue {
  duration = 0;
  chapter = "";
  label = 0;
  constructor(readonly comment: string) {}
}
class KeyframeEase {
  constructor(readonly speed: number, readonly influence: number) {}
}

const TEXT_STYLE = {
  font: "ArialMT", fontSize: 36, applyFill: true, fillColor: [1, 1, 1], applyStroke: false, strokeColor: [0, 0, 0], strokeWidth: 0, tracking: 0, autoLeading: true, leading: 0,
};
/** As in After Effects: the Character panel follows the text that was styled last, and new text starts with its style. */
let characterPanel = {};
const textDocument = (text: string) => ({
  ...TEXT_STYLE,
  ...characterPanel,
  text,
  resetCharStyle() {
    Object.assign(this, TEXT_STYLE);
  },
  resetParagraphStyle() {},
});

/** A property or a group of them. */
export class Prop {
  parentProperty: Prop | null = null;
  children: Prop[] = [];
  keys: { time: number; value: any; type: number }[] = [];
  enabled = true;
  isModified = false;
  expression = "";
  expressionEnabled = false;
  expressionError = "";
  hasMin = false;
  hasMax = false;
  canVaryOverTime = true;
  eases: number[] = [];
  /** What may be added to an indexed group. */
  factory?: (matchName: string) => Prop | undefined;
  constructor(
    public name: string,
    readonly matchName: string,
    readonly propertyType: number,
    readonly propertyValueType = PropertyValueType.NO_VALUE!,
    public value: any = undefined,
  ) {}
  add(...children: Prop[]) {
    for (const child of children) child.parentProperty = this;
    this.children.push(...children);
    return this;
  }
  get numProperties() {
    return this.children.length;
  }
  get propertyIndex() {
    return this.parentProperty!.children.indexOf(this) + 1;
  }
  get propertyDepth(): number {
    return this.parentProperty ? this.parentProperty.propertyDepth + 1 : 0;
  }
  propertyGroup = (up: number): Prop => (up === 0 ? this : this.parentProperty!.propertyGroup(up - 1));
  property = (key: string | number): Prop | null =>
    (typeof key === "number" ? this.children[key - 1] : this.children.find((c) => c.name === key || c.matchName === key)) ?? null;
  get canSetEnabled() {
    return this.parentProperty?.propertyType === PropertyType.INDEXED_GROUP;
  }
  get canSetExpression() {
    return this.propertyType === PropertyType.PROPERTY && this.canVaryOverTime;
  }
  canAddProperty = (name: string) => this.factory?.(name) !== undefined;
  addProperty(name: string) {
    const made = this.factory?.(name);
    if (!made) throw new Error(`Cannot add ${name}`);
    this.add(made);
    return made;
  }
  remove() {
    this.parentProperty!.children.splice(this.propertyIndex - 1, 1);
  }
  get numKeys() {
    return this.keys.length;
  }
  setValue(value: any) {
    if (this.numKeys) throw new Error("setValue on a property with keyframes");
    this.value = value;
    if (this.propertyValueType === PropertyValueType.TEXT_DOCUMENT) characterPanel = { ...value };
    this.isModified = true;
  }
  setValueAtTime(time: number, value: any) {
    this.keys = [...this.keys.filter((k) => Math.abs(k.time - time) > 1e-6), { time, value, type: KeyframeInterpolationType.LINEAR! }].sort((a, b) => a.time - b.time);
    this.isModified = true;
  }
  valueAtTime() {
    // Real After Effects reports a broken expression only once it runs.
    this.expressionError = this.expression.includes("broken") ? "ReferenceError: broken is not defined" : "";
    return this.keys[0]?.value ?? this.value;
  }
  removeKey = (i: number) => void this.keys.splice(i - 1, 1);
  keyTime = (i: number) => this.keys[i - 1]!.time;
  keyValue = (i: number) => this.keys[i - 1]!.value;
  keyInInterpolationType = (i: number) => this.keys[i - 1]!.type;
  keyOutInterpolationType = (i: number) => this.keys[i - 1]!.type;
  nearestKeyIndex = (time: number) => this.keys.reduce((best, k, i) => (Math.abs(k.time - time) < Math.abs(this.keys[best]!.time - time) ? i : best), 0) + 1;
  isInterpolationTypeValid = () => true;
  setInterpolationTypeAtKey = (i: number, type: number) => void (this.keys[i - 1]!.type = type);
  setTemporalEaseAtKey(_i: number, ease: KeyframeEase[]) {
    const need = this.propertyValueType === PropertyValueType.ThreeD ? 3 : this.propertyValueType === PropertyValueType.TwoD ? 2 : 1;
    if (ease.length !== need) throw new Error(`Needs ${need} eases, got ${ease.length}`);
    this.eases.push(ease[0]!.influence);
  }
  setSpatialAutoBezierAtKey = () => {};
  setSpatialContinuousAtKey = () => {};
  setSpatialTangentsAtKey = () => {};
}

const leaf = (name: string, matchName: string, type: string, value: any) => new Prop(name, matchName, PropertyType.PROPERTY!, PropertyValueType[type], value);
/** As in After Effects, where even reading such a value is an error. */
const unreadable = (name: string, matchName: string) =>
  Object.defineProperty(leaf(name, matchName, "CUSTOM_VALUE", undefined), "value", {
    get: () => {
      throw new Error("This propertyValueType CUSTOM_VALUE has not been implemented.");
    },
  });
const group = (name: string, matchName: string, ...children: Prop[]) => new Prop(name, matchName, PropertyType.NAMED_GROUP!).add(...children);
const indexed = (name: string, matchName: string, factory: Prop["factory"]) => Object.assign(new Prop(name, matchName, PropertyType.INDEXED_GROUP!), { factory });

const vectors: Record<string, () => Prop> = {
  "ADBE Vector Shape - Rect": () => group("Rectangle Path 1", "ADBE Vector Shape - Rect", leaf("Size", "ADBE Vector Rect Size", "TwoD", [100, 100]), leaf("Roundness", "ADBE Vector Rect Roundness", "OneD", 0)),
  "ADBE Vector Shape - Ellipse": () => group("Ellipse Path 1", "ADBE Vector Shape - Ellipse", leaf("Size", "ADBE Vector Ellipse Size", "TwoD", [100, 100])),
  "ADBE Vector Shape - Group": () => group("Path 1", "ADBE Vector Shape - Group", leaf("Path", "ADBE Vector Shape", "SHAPE", new Shape())),
  "ADBE Vector Shape - Star": () =>
    group("Polystar Path 1", "ADBE Vector Shape - Star", leaf("Type", "ADBE Vector Star Type", "OneD", 1), leaf("Points", "ADBE Vector Star Points", "OneD", 5),
      leaf("Inner Radius", "ADBE Vector Star Inner Radius", "OneD", 50), leaf("Outer Radius", "ADBE Vector Star Outer Radius", "OneD", 100)),
  "ADBE Vector Filter - Trim": () => group("Trim Paths 1", "ADBE Vector Filter - Trim", leaf("Start", "ADBE Vector Trim Start", "OneD", 0), leaf("End", "ADBE Vector Trim End", "OneD", 100)),
  "ADBE Vector Graphic - Stroke": () => group("Stroke 1", "ADBE Vector Graphic - Stroke", leaf("Color", "ADBE Vector Stroke Color", "COLOR", [1, 1, 1, 1]), leaf("Stroke Width", "ADBE Vector Stroke Width", "OneD", 2)),
  "ADBE Vector Graphic - Fill": () => group("Fill 1", "ADBE Vector Graphic - Fill", leaf("Color", "ADBE Vector Fill Color", "COLOR", [1, 0, 0, 1])),
};
const vectorGroup = () =>
  group("Group 1", "ADBE Vector Group", indexed("Contents", "ADBE Vectors Group", (n) => vectors[n]?.()),
    group("Transform", "ADBE Vector Transform Group", leaf("Position", "ADBE Vector Position", "TwoD_SPATIAL", [0, 0]), leaf("Rotation", "ADBE Vector Rotation", "OneD", 0)));
const mask = () =>
  Object.assign(group("Mask 1", "ADBE Mask Atom", leaf("Mask Path", "ADBE Mask Shape", "SHAPE", new Shape()), leaf("Mask Feather", "ADBE Mask Feather", "TwoD", [0, 0]),
    leaf("Mask Opacity", "ADBE Mask Opacity", "OneD", 100), leaf("Mask Expansion", "ADBE Mask Offset", "OneD", 0)), { maskMode: MaskMode.ADD, inverted: false });
const blur = () => group("Gaussian Blur", "ADBE Gaussian Blur 2", leaf("Blurriness", "ADBE Gaussian Blur 2-0001", "OneD", 0), unreadable("Gradient", "custom"));

let nextId = 1;

class Item {
  id = nextId++;
  label = 0;
  comment = "";
  parentFolder: any = null;
  constructor(public name: string) {}
  remove() {
    const { list } = project;
    if (this instanceof FolderItem) for (const child of list.filter((i) => i.parentFolder === this)) child.remove();
    list.splice(list.indexOf(this), 1);
  }
}
class FolderItem extends Item {
  get numItems() {
    return project.list.filter((i) => i.parentFolder === this).length;
  }
}
class SolidSource {}
class PlaceholderSource {}
class FootageItem extends Item {
  hasVideo = true;
  hasAudio = false;
  width = 640;
  height = 360;
  duration = 5;
  frameRate = 24;
  footageMissing = false;
  constructor(name: string, public file: FakeFile | null, readonly mainSource: any = { conformFrameRate: 0 }) {
    super(name);
  }
  replace(file: FakeFile) {
    this.file = file;
  }
}

export class Layer extends Prop {
  id = nextId++;
  private span = { start: 0, in: 0, out: 0 };
  stretch = 100;
  parent: Layer | null = null;
  solo = false;
  locked = false;
  shy = false;
  threeDLayer = false;
  motionBlur = false;
  guideLayer = false;
  adjustmentLayer = false;
  nullLayer = false;
  blendingMode = BlendingMode.NORMAL;
  hasTrackMatte = false;
  trackMatteType = TrackMatteType.NO_TRACK_MATTE;
  trackMatteLayer: Layer | null = null;
  canSetCollapseTransformation = false;
  constructor(public containingComp: CompItem, name: string, readonly source: any = null) {
    super(name, "ADBE AV Layer", PropertyType.NAMED_GROUP!);
    this.span.out = containingComp.duration;
    this.add(
      group("Transform", "ADBE Transform Group", leaf("Anchor Point", "ADBE Anchor Point", "ThreeD_SPATIAL", [0, 0, 0]), leaf("Position", "ADBE Position", "ThreeD_SPATIAL", [0, 0, 0]),
        leaf("Scale", "ADBE Scale", "ThreeD", [100, 100, 100]), leaf("Rotation", "ADBE Rotate Z", "OneD", 0), leaf("Opacity", "ADBE Opacity", "OneD", 100)),
      indexed("Effects", "ADBE Effect Parade", (n) => (n === "ADBE Gaussian Blur 2" ? blur() : undefined)),
      indexed("Masks", "ADBE Mask Parade", (n) => (n === "ADBE Mask Atom" ? mask() : undefined)),
      leaf("Marker", "ADBE Marker", "MARKER", undefined),
    );
  }
  // As in After Effects: the start moves the whole layer, and the in point moves the out point.
  get startTime() {
    return this.span.start;
  }
  set startTime(time: number) {
    const by = time - this.span.start;
    this.span = { start: time, in: this.span.in + by, out: this.span.out + by };
  }
  get inPoint() {
    return this.span.in;
  }
  set inPoint(time: number) {
    this.span = { ...this.span, in: time, out: this.span.out + time - this.span.in };
  }
  get outPoint() {
    return this.span.out;
  }
  set outPoint(time: number) {
    this.span.out = time;
  }
  get index() {
    return this.containingComp.stack.indexOf(this) + 1;
  }
  override remove() {
    this.containingComp.stack.splice(this.index - 1, 1);
  }
  private place(at: number) {
    const { stack } = this.containingComp;
    stack.splice(this.index - 1, 1);
    stack.splice(at, 0, this);
  }
  moveBefore = (other: Layer) => this.place(other.index - 1);
  moveAfter = (other: Layer) => this.place(other.index - 1);
  setTrackMatte(layer: Layer, type: number) {
    Object.assign(this, { hasTrackMatte: true, trackMatteLayer: layer, trackMatteType: type });
  }
  removeTrackMatte = () => void Object.assign(this, { hasTrackMatte: false, trackMatteLayer: null });
  duplicate() {
    const copy = new Layer(this.containingComp, this.name, this.source);
    Object.assign(copy, { startTime: this.startTime, inPoint: this.inPoint, outPoint: this.outPoint });
    this.containingComp.stack.splice(this.index - 1, 0, copy);
    return copy;
  }
  copyToComp = (comp: CompItem) => void comp.stack.unshift(new Layer(comp, this.name, this.source));
  sourceRectAtTime = () => ({ left: 0, top: -30, width: 200, height: 40 });
}
class TextLayer extends Layer {}
class ShapeLayer extends Layer {}
class CameraLayer extends Layer {}
class LightLayer extends Layer {}

export class CompItem extends Item {
  stack: Layer[] = [];
  bgColor = [0, 0, 0];
  time = 0;
  private area = { start: 0, duration: 0 };
  motionBlur = false;
  hasVideo = true;
  resolutionFactor = [1, 1];
  selectedLayers: Layer[] = [];
  markerProperty = leaf("Marker", "ADBE Marker", "MARKER", undefined);
  constructor(name: string, public width: number, public height: number, public pixelAspect: number, public duration: number, public frameRate: number) {
    super(name);
    this.area.duration = duration;
  }
  // As in After Effects: the start keeps the end, and is ignored when it is not before the end.
  get workAreaStart() {
    return this.area.start;
  }
  set workAreaStart(time: number) {
    const end = this.area.start + this.area.duration;
    if (time < this.area.start) this.area.start = time;
    else if (time < end) this.area = { start: time, duration: end - time };
  }
  get workAreaDuration() {
    return this.area.duration;
  }
  set workAreaDuration(duration: number) {
    this.area.duration = duration;
  }
  get frameDuration() {
    return 1 / this.frameRate;
  }
  get numLayers() {
    return this.stack.length;
  }
  layer = (i: number) => this.stack[i - 1];
  openInViewer = () => void (project.activeItem = this);
  duplicate() {
    return project.addItem(new CompItem(`${this.name} 2`, this.width, this.height, 1, this.duration, this.frameRate));
  }
  private push<T extends Layer>(layer: T) {
    this.stack.unshift(layer);
    return layer;
  }
  layers = {
    add: (item: Item) => this.push(new Layer(this, item.name, item)),
    addText: (text: string) => {
      const layer = this.push(new TextLayer(this, text));
      layer.add(group("Text", "ADBE Text Properties", leaf("Source Text", "ADBE Text Document", "TEXT_DOCUMENT", textDocument(text))));
      return layer;
    },
    addShape: () => {
      const layer = this.push(new ShapeLayer(this, "Shape Layer 1"));
      layer.add(indexed("Contents", "ADBE Root Vectors Group", (n) => (n === "ADBE Vector Group" ? vectorGroup() : undefined)));
      return layer;
    },
    addSolid: (_color: number[], name: string) => this.push(new Layer(this, name, project.addItem(new FootageItem(name, null, new SolidSource())))),
    addNull: () => Object.assign(this.push(new Layer(this, "Null 1")), { nullLayer: true }),
    addCamera: (name: string) => this.push(new CameraLayer(this, name)),
    addLight: (name: string) => this.push(new LightLayer(this, name)),
    precompose: (indices: number[], name: string) => {
      const nested = project.addItem(new CompItem(name, this.width, this.height, 1, this.duration, this.frameRate));
      nested.stack = indices.map((i) => this.layer(i)!);
      this.stack = this.stack.filter((l) => !nested.stack.includes(l));
      for (const layer of nested.stack) layer.containingComp = nested;
      this.push(new Layer(this, name, nested));
      return nested;
    },
  };
  saveFrameToPng(_time: number, file: FakeFile) {
    faults.frameFactors.push(this.resolutionFactor[0]!);
    // The real one can finish after the script does.
    setTimeout(() => writeFileSync(file.fsName, Buffer.from("89504e470d0a1a0a0000000049454e44ae426082", "hex")), 80);
  }
}

class FakeProject {
  rootFolder = new FolderItem("Root");
  list: Item[] = [];
  activeItem: Item | null = null;
  file: FakeFile | null = null;
  dirty = false;
  bitsPerChannel = 8;
  expressionEngine = "javascript-1.0";
  addItem<T extends Item>(item: T): T {
    item.parentFolder = this.rootFolder;
    this.list.push(item);
    return item;
  }
  get numItems() {
    return this.list.length;
  }
  item = (i: number) => this.list[i - 1];
  itemByID = (id: number) => this.list.find((i) => i.id === id) ?? null;
  layerByID = (id: number) => this.list.flatMap((i) => (i instanceof CompItem ? i.stack : [])).find((l) => l.id === id) ?? null;
  items = {
    addComp: (name: string, w: number, h: number, aspect: number, duration: number, rate: number) => this.addItem(new CompItem(name, w, h, aspect, duration, rate)),
    addFolder: (name: string) => this.addItem(new FolderItem(name)),
  };
  importFile(options: { file: FakeFile }) {
    if (options.file.name.endsWith(".bad")) throw new Error("Unsupported file type");
    return this.addItem(new FootageItem(options.file.name, options.file));
  }
  close() {
    project = app.project = new FakeProject();
    return true;
  }
  save(file?: FakeFile) {
    if (file) this.file = file;
    writeFileSync(this.file!.fsName, "project");
    this.dirty = false;
  }
  renderQueue = {
    list: [] as any[],
    rendering: false,
    get numItems() {
      return this.list.length;
    },
    item: (i: number) => this.renderQueue.list[i - 1],
    items: {
      add: (comp: CompItem) => {
        const { list } = this.renderQueue;
        const module = { templates: ["H.264", "_HIDDEN X-Factor 8"], file: null as FakeFile | null, applyTemplate: () => {} };
        const item = {
          comp, status: RQItemStatus.QUEUED, render: true, templates: ["Best Settings", "_HIDDEN"], timeSpanStart: 0, timeSpanDuration: comp.duration,
          applyTemplate: () => {}, outputModule: () => module, remove: () => void list.splice(list.indexOf(item), 1),
          get index() {
            return list.indexOf(item) + 1;
          },
        };
        list.push(item);
        return item;
      },
    },
    render: () => {
      // Rendering blocks After Effects.
      const until = Date.now() + faults.renderMs;
      while (Date.now() < until);
      for (const item of this.renderQueue.list) {
        if (!item.render || item.status !== RQItemStatus.QUEUED) continue;
        faults.rendered.push(item.comp.name);
        item.status = faults.stopRender ? RQItemStatus.USER_STOPPED : RQItemStatus.DONE;
        if (!faults.stopRender) writeFileSync(item.outputModule().file.fsName, "video");
      }
    },
  };
}

let project: FakeProject;
/** Set by a test to change how the next calls behave, or read to see what they did. */
export const faults = { renderMs: 0, stopRender: false, frameFactors: [] as number[], rendered: [] as string[], undo: [] as string[], openGroups: 0 };

const font = (postScriptName: string, familyName: string, styleName: string) => ({ postScriptName, familyName, styleName });
const FONTS = [[font("ArialMT", "Arial", "Regular"), font("Arial-BoldMT", "Arial", "Bold")], [font("Georgia", "Georgia", "Regular")]];

export let app: any;

/** Runs the built bridge script. Returns the simulated app and a function that stops its loop. */
export function startAfterEffects(script: string, home: string) {
  Object.assign(faults, { renderMs: 0, stopRender: false, frameFactors: [], rendered: [], undo: [], openGroups: 0 });
  const timers = new Map<number, NodeJS.Timeout>();
  const $: any = { getenv: (name: string) => (name === "USERPROFILE" ? home : null) };
  app = {
    version: "27.0.1x1", isoLanguage: "en_US",
    fonts: { allFonts: FONTS, getFontsByPostScriptName: (name: string) => FONTS.flat().filter((f) => f.postScriptName === name) },
    effects: [
      { displayName: "Gaussian Blur", matchName: "ADBE Gaussian Blur 2", category: "Blur & Sharpen" },
      { displayName: "Old", matchName: "ADBE Old", category: "" },
    ],
    beginUndoGroup: (name: string) => (faults.undo.push(name), faults.openGroups++),
    endUndoGroup: () => faults.openGroups--,
    beginSuppressDialogs: () => {}, endSuppressDialogs: () => {},
    newProject: () => (project = app.project = new FakeProject()),
    open: (file: FakeFile) => {
      project = app.project = new FakeProject();
      project.file = file;
      return project;
    },
    scheduleTask: (code: string, ms: number) => {
      const id = timers.size + 1;
      timers.set(id, setInterval(() => runInContext(code, context), Math.min(ms, 15)));
      return id;
    },
    cancelTask: (id: number) => clearInterval(timers.get(id)),
  };
  project = app.project = new FakeProject();
  const context = createContext({
    $, app, File: FakeFile, Folder: FakeFolder, Shape, MarkerValue, KeyframeEase, CompItem, FolderItem, SolidSource, PlaceholderSource,
    TextLayer, ShapeLayer, CameraLayer, LightLayer, PropertyType, PropertyValueType, KeyframeInterpolationType, RQItemStatus, BlendingMode,
    TrackMatteType, MaskMode, ParagraphJustification, CloseOptions: {}, ImportAsType: { FOOTAGE: 1, COMP: 2, COMP_CROPPED_LAYERS: 3 },
    ImportOptions: class {
      constructor(readonly file: FakeFile) {}
      canImportAs = () => true;
    },
  });
  // Arrays made outside the script must count as arrays inside it.
  runInContext("(function (outer) { Object.defineProperty(Array, Symbol.hasInstance, { value: function (v) { return outer.isArray(v); } }); })", context)(Array);
  $.global = context;
  runInContext(script, context);
  return { rerun: () => runInContext(script, context), stop: () => timers.forEach((t) => clearInterval(t)) };
}
