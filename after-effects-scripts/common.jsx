// Shared helpers. ExtendScript is ES3: no JSON, no Array.prototype.indexOf, no trailing commas,
// and mixed && and || need brackets because both have the same precedence.

function fail(code, message) {
  var error = new Error(message);
  error.mcpCode = code;
  throw error;
}

function has(value) {
  return value !== undefined && value !== null;
}

// ---------------------------------------------------------------- JSON

function quote(text) {
  var out = '"';
  for (var i = 0; i < text.length; i++) {
    var c = text.charAt(i);
    var code = text.charCodeAt(i);
    if (c === '"' || c === "\\") out += "\\" + c;
    else if (code < 32 || code > 126) out += "\\u" + ("000" + code.toString(16)).slice(-4);
    else out += c;
  }
  return out + '"';
}

function stringify(value) {
  if (value === null || value === undefined) return "null";
  if (typeof value === "number") return isFinite(value) ? String(value) : "null";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "string") return quote(value);
  var parts = [];
  if (value instanceof Array) {
    for (var i = 0; i < value.length; i++) parts.push(stringify(value[i]));
    return "[" + parts.join(",") + "]";
  }
  for (var key in value) {
    if (value.hasOwnProperty(key) && value[key] !== undefined) parts.push(quote(key) + ":" + stringify(value[key]));
  }
  return "{" + parts.join(",") + "}";
}

/** Only text that is pure JSON reaches eval. This is the check from Douglas Crockford's json2.js.
 * ExtendScript ends a regular expression at a / inside brackets unless it is escaped. */
function parseJson(text) {
  var rest = text
    .replace(/\\(?:["\\\/bfnrt]|u[0-9a-fA-F]{4})/g, "@")
    .replace(/"[^"\\\n\r]*"|true|false|null|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?/g, "]")
    .replace(/(?:^|:|,)(?:\s*\[)+/g, "");
  if (!/^[\],:{}\s]*$/.test(rest)) fail("BAD_REQUEST", "The request is not valid JSON");
  return eval("(" + text + ")");
}

// ---------------------------------------------------------------- project items

function itemById(id) {
  var item = null;
  try {
    item = app.project.itemByID(id);
  } catch (e) {
    item = null;
  }
  if (!item) fail("ITEM_NOT_FOUND", "No project item has the id " + id + ". Use list_items.");
  return item;
}

function folderById(id) {
  if (!has(id)) return app.project.rootFolder;
  if (id === 0) return app.project.rootFolder;
  var item = itemById(id);
  if (!(item instanceof FolderItem)) fail("INVALID_INPUT", '"' + item.name + '" is not a folder');
  return item;
}

/** The composition with this id, or the open one. */
function compById(id) {
  if (has(id)) {
    var item = itemById(id);
    if (!(item instanceof CompItem)) fail("INVALID_INPUT", '"' + item.name + '" is not a composition');
    return item;
  }
  var active = app.project.activeItem;
  if (!(active instanceof CompItem)) fail("NO_COMPOSITION", "No composition is open. Give a compId from list_items.");
  return active;
}

function layerById(id) {
  var layer = null;
  try {
    layer = app.project.layerByID(id);
  } catch (e) {
    layer = null;
  }
  if (!layer) fail("LAYER_NOT_FOUND", "No layer has the id " + id + ". Use get_composition.");
  return layer;
}

function itemType(item) {
  if (item instanceof CompItem) return "composition";
  if (item instanceof FolderItem) return "folder";
  if (item.mainSource instanceof SolidSource) return "solid";
  if (item.mainSource instanceof PlaceholderSource) return "placeholder";
  return "footage";
}

function describeItem(item) {
  var type = itemType(item);
  var out = { id: item.id, name: item.name, type: type };
  if (item.parentFolder && item.parentFolder.id !== app.project.rootFolder.id) out.folderId = item.parentFolder.id;
  if (item.label) out.label = item.label;
  if (item.comment) out.comment = item.comment;
  if (type === "folder") {
    out.items = item.numItems;
    return out;
  }
  if (item.hasVideo) {
    out.width = item.width;
    out.height = item.height;
  }
  if (item.duration) {
    out.duration = item.duration;
    out.frameRate = item.frameRate;
  }
  if (type === "footage") {
    out.hasVideo = item.hasVideo;
    out.hasAudio = item.hasAudio;
    if (item.file) out.path = item.file.fsName;
    if (item.footageMissing) out.missing = true;
  }
  return out;
}

// ---------------------------------------------------------------- layers

var BLENDING_MODES = [
  "NORMAL", "DISSOLVE", "DARKEN", "MULTIPLY", "COLOR_BURN", "LINEAR_BURN", "DARKER_COLOR", "ADD", "LIGHTEN", "SCREEN", "COLOR_DODGE",
  "LINEAR_DODGE", "LIGHTER_COLOR", "OVERLAY", "SOFT_LIGHT", "HARD_LIGHT", "LINEAR_LIGHT", "VIVID_LIGHT", "PIN_LIGHT", "HARD_MIX",
  "DIFFERENCE", "EXCLUSION", "SUBTRACT", "DIVIDE", "HUE", "SATURATION", "COLOR", "LUMINOSITY", "STENCIL_ALPHA", "STENCIL_LUMA",
  "SILHOUETE_ALPHA", "SILHOUETTE_LUMA", "ALPHA_ADD", "LUMINESCENT_PREMUL"
];
var MATTE_TYPES = ["ALPHA", "ALPHA_INVERTED", "LUMA", "LUMA_INVERTED"];

/** The name of an enum value, in lower case. */
function enumName(type, names, value) {
  for (var i = 0; i < names.length; i++) if (type[names[i]] === value) return names[i].toLowerCase();
  return undefined;
}

function layerType(layer) {
  if (layer instanceof TextLayer) return "text";
  if (layer instanceof ShapeLayer) return "shape";
  if (layer instanceof CameraLayer) return "camera";
  if (layer instanceof LightLayer) return "light";
  if (layer.nullLayer) return "null";
  if (layer.adjustmentLayer) return "adjustment";
  if (layer.source instanceof CompItem) return "composition";
  if (layer.source && layer.source.mainSource instanceof SolidSource) return "solid";
  return "footage";
}

function describeLayer(layer) {
  var type = layerType(layer);
  var out = { id: layer.id, index: layer.index, name: layer.name, type: type, start: layer.startTime, "in": layer.inPoint, "out": layer.outPoint };
  if (layer.stretch !== 100) out.stretch = layer.stretch;
  if (layer.source) out.itemId = layer.source.id;
  if (layer.parent) out.parentId = layer.parent.id;
  if (!layer.enabled) out.enabled = false;
  if (layer.solo) out.solo = true;
  if (layer.locked) out.locked = true;
  if (layer.shy) out.shy = true;
  if (type === "camera" || type === "light") return out;
  if (layer.threeDLayer) out.threeD = true;
  if (layer.motionBlur) out.motionBlur = true;
  if (layer.guideLayer) out.guide = true;
  if (layer.adjustmentLayer && type !== "adjustment") out.adjustment = true;
  if (layer.blendingMode !== BlendingMode.NORMAL) out.blendingMode = enumName(BlendingMode, BLENDING_MODES, layer.blendingMode);
  if (layer.hasTrackMatte) {
    out.trackMatte = { type: enumName(TrackMatteType, MATTE_TYPES, layer.trackMatteType) };
    if (layer.trackMatteLayer) out.trackMatte.layerId = layer.trackMatteLayer.id;
  }
  if (type === "text") out.text = layer.property("ADBE Text Properties").property("ADBE Text Document").value.text.replace(/\r/g, "\n");
  var effects = layer.property("ADBE Effect Parade");
  if (effects && effects.numProperties > 0) {
    out.effects = [];
    for (var i = 1; i <= effects.numProperties; i++) out.effects.push(effects.property(i).name);
  }
  return out;
}

function describeComp(comp) {
  return {
    id: comp.id,
    name: comp.name,
    width: comp.width,
    height: comp.height,
    duration: comp.duration,
    frameRate: comp.frameRate,
    pixelAspect: comp.pixelAspect,
    background: comp.bgColor,
    time: comp.time,
    workArea: { start: comp.workAreaStart, duration: comp.workAreaDuration },
    motionBlur: comp.motionBlur,
    layers: comp.numLayers
  };
}
