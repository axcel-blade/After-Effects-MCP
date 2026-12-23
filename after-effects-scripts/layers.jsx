// Layer commands: add, change, copy, delete, split and precompose, and masks, shapes and text.

var TRANSFORM = {
  anchorPoint: "ADBE Anchor Point",
  position: "ADBE Position",
  scale: "ADBE Scale",
  rotation: "ADBE Rotate Z",
  opacity: "ADBE Opacity"
};

function setTransform(layer, params) {
  for (var key in TRANSFORM) {
    if (!TRANSFORM.hasOwnProperty(key) || !has(params[key])) continue;
    var property = layer.property("ADBE Transform Group").property(TRANSFORM[key]);
    if (!property) fail("INVALID_INPUT", '"' + layer.name + '" has no ' + key);
    if (property.numKeys > 0) fail("HAS_KEYFRAMES", key + ' of "' + layer.name + '" is animated. Use set_keyframes or delete_keyframes.');
    property.setValue(params[key]);
  }
}

function setLayerFields(layer, params) {
  var comp = layer.containingComp;
  if (params.locked === false) layer.locked = false;
  if (layer.locked) fail("LOCKED", '"' + layer.name + '" is locked. Pass locked: false to unlock it.');
  if (has(params.name)) layer.name = params.name;
  if (has(params.stretch)) layer.stretch = params.stretch;
  if (has(params.start)) layer.startTime = params.start;
  if (has(params["in"])) {
    var out = has(params["out"]) ? params["out"] : layer.outPoint;
    if (layer.stretch > 0 && params["in"] >= out) fail("INVALID_INPUT", "in must be before out (" + out + ")");
    // Changing the in point moves the out point too.
    layer.inPoint = params["in"];
    layer.outPoint = out;
  }
  if (has(params["out"])) layer.outPoint = params["out"];
  if (has(params.enabled)) layer.enabled = params.enabled;
  if (has(params.audioEnabled)) layer.audioEnabled = params.audioEnabled;
  if (has(params.solo)) layer.solo = params.solo;
  if (has(params.shy)) layer.shy = params.shy;
  if (has(params.label)) layer.label = params.label;
  if (has(params.threeD)) layer.threeDLayer = params.threeD;
  if (has(params.motionBlur)) layer.motionBlur = params.motionBlur;
  if (has(params.guide)) layer.guideLayer = params.guide;
  if (has(params.adjustment)) layer.adjustmentLayer = params.adjustment;
  if (has(params.blendingMode)) layer.blendingMode = BlendingMode[params.blendingMode.toUpperCase()];
  if (has(params.collapse)) {
    if (!layer.canSetCollapseTransformation) fail("INVALID_INPUT", '"' + layer.name + '" cannot collapse transformations');
    layer.collapseTransformation = params.collapse;
  }
  if (params.parentId === null) layer.parent = null;
  else if (has(params.parentId)) layer.parent = siblingLayer(layer, params.parentId);
  if (params.trackMatte === null) layer.removeTrackMatte();
  else if (has(params.trackMatte)) {
    if (!layer.setTrackMatte) fail("UNSUPPORTED", "Track mattes need After Effects 23 or later");
    layer.setTrackMatte(siblingLayer(layer, params.trackMatte.layerId), TrackMatteType[params.trackMatte.type.toUpperCase()]);
  }
  if (has(params.index)) {
    if (params.index > comp.numLayers) fail("INVALID_INPUT", "The composition has " + comp.numLayers + " layers");
    if (params.index < layer.index) layer.moveBefore(comp.layer(params.index));
    else if (params.index > layer.index) layer.moveAfter(comp.layer(params.index));
  }
  setTransform(layer, params);
  if (params.locked === true) layer.locked = true;
}

function siblingLayer(layer, id) {
  var other = layerById(id);
  if (other.containingComp.id !== layer.containingComp.id) fail("INVALID_INPUT", "Both layers must be in the same composition");
  if (other.id === layer.id) fail("INVALID_INPUT", "A layer cannot refer to itself");
  return other;
}

commands.add_layer = function (params) {
  var comp = compById(params.compId);
  var color = params.color || [1, 1, 1];
  var width = params.width || comp.width;
  var height = params.height || comp.height;
  var center = [comp.width / 2, comp.height / 2];
  var layer;
  switch (params.type) {
    case "item":
      if (!has(params.itemId)) fail("INVALID_INPUT", "Give an itemId from list_items");
      var item = itemById(params.itemId);
      if (item instanceof FolderItem) fail("INVALID_INPUT", "A folder cannot be a layer");
      layer = comp.layers.add(item);
      break;
    case "text":
      layer = comp.layers.addText((params.text || "").replace(/\r?\n/g, "\r"));
      // After Effects gives new text the style of the text that was selected last.
      var source = layer.property("ADBE Text Properties").property("ADBE Text Document");
      var doc = source.value;
      doc.resetCharStyle();
      doc.resetParagraphStyle();
      source.setValue(doc);
      break;
    case "shape":
      layer = comp.layers.addShape();
      break;
    case "solid":
      layer = comp.layers.addSolid(color, params.name || "Solid", width, height, 1);
      break;
    case "adjustment":
      layer = comp.layers.addSolid(color, params.name || "Adjustment Layer", width, height, 1);
      layer.adjustmentLayer = true;
      break;
    case "null":
      layer = comp.layers.addNull();
      break;
    case "camera":
      layer = comp.layers.addCamera(params.name || "Camera", center);
      break;
    case "light":
      layer = comp.layers.addLight(params.name || "Light", center);
      break;
    default:
      fail("INVALID_INPUT", "Unknown layer type " + params.type);
  }
  setLayerFields(layer, params);
  return describeLayer(layer);
};

commands.update_layers = function (params) {
  var layers = [];
  var i;
  for (i = 0; i < params.layers.length; i++) layers.push(layerById(params.layers[i].id));
  for (i = 0; i < layers.length; i++) setLayerFields(layers[i], params.layers[i]);
  var out = [];
  for (i = 0; i < layers.length; i++) out.push(describeLayer(layers[i]));
  return { layers: out };
};

function layersById(ids) {
  var layers = [];
  for (var i = 0; i < ids.length; i++) {
    var layer = layerById(ids[i]);
    if (layer.locked) fail("LOCKED", '"' + layer.name + '" is locked. Unlock it with update_layers.');
    layers.push(layer);
  }
  return layers;
}

commands.duplicate_layers = function (params) {
  var layers = [];
  var i;
  for (i = 0; i < params.ids.length; i++) layers.push(layerById(params.ids[i]));
  var target = has(params.compId) ? compById(params.compId) : null;
  var out = [];
  for (i = 0; i < layers.length; i++) {
    var copy;
    if (target && target.id !== layers[i].containingComp.id) {
      var before = {};
      var n;
      for (n = 1; n <= target.numLayers; n++) before[target.layer(n).id] = true;
      layers[i].copyToComp(target);
      copy = null;
      for (n = 1; n <= target.numLayers; n++) if (!before[target.layer(n).id]) copy = target.layer(n);
      if (!copy) fail("AFTER_EFFECTS_ERROR", "After Effects did not copy the layer");
    } else copy = layers[i].duplicate();
    out.push(copy);
  }
  for (i = 0; i < out.length; i++) out[i] = describeLayer(out[i]);
  return { layers: out };
};

commands.delete_layers = function (params) {
  var layers = layersById(params.ids);
  var names = [];
  var i;
  for (i = 0; i < layers.length; i++) names.push(layers[i].name);
  for (i = 0; i < layers.length; i++) layers[i].remove();
  return { deleted: names };
};

commands.split_layer = function (params) {
  var layer = layersById([params.id])[0];
  var start = Math.min(layer.inPoint, layer.outPoint);
  var end = Math.max(layer.inPoint, layer.outPoint);
  if (params.time <= start || params.time >= end) fail("INVALID_INPUT", "The time must be inside the layer, between " + start + " and " + end);
  var second = layer.duplicate();
  second.inPoint = params.time;
  second.outPoint = end;
  layer.outPoint = params.time;
  return { layers: [describeLayer(layer), describeLayer(second)] };
};

commands.precompose_layers = function (params) {
  var layers = layersById(params.ids);
  var comp = layers[0].containingComp;
  var indices = [];
  for (var i = 0; i < layers.length; i++) {
    if (layers[i].containingComp.id !== comp.id) fail("INVALID_INPUT", "All layers must be in the same composition");
    indices.push(layers[i].index);
  }
  if (!params.moveAttributes && layers.length > 1) fail("INVALID_INPUT", "Attributes can stay in the composition only for a single layer");
  var nested = comp.layers.precompose(indices, params.name, params.moveAttributes);
  var out = { composition: describeComp(nested) };
  for (var n = 1; n <= comp.numLayers; n++) {
    if (comp.layer(n).source && comp.layer(n).source.id === nested.id) out.layer = describeLayer(comp.layer(n));
  }
  return out;
};

// ---------------------------------------------------------------- text

function describeText(doc) {
  var out = { text: doc.text.replace(/\r/g, "\n"), font: doc.font, size: doc.fontSize, tracking: doc.tracking };
  if (doc.applyFill) out.color = doc.fillColor;
  if (doc.applyStroke) {
    out.strokeColor = doc.strokeColor;
    out.strokeWidth = doc.strokeWidth;
  }
  if (!doc.autoLeading) out.leading = doc.leading;
  if (doc.boxText) out.boxSize = doc.boxTextSize;
  return out;
}

commands.set_text = function (params) {
  var layer = layersById([params.layerId])[0];
  if (!(layer instanceof TextLayer)) fail("INVALID_INPUT", '"' + layer.name + '" is not a text layer');
  var property = layer.property("ADBE Text Properties").property("ADBE Text Document");
  if (property.numKeys > 0) fail("HAS_KEYFRAMES", "The text is animated. Remove its keyframes first.");
  var doc = property.value;
  if (has(params.font) && app.fonts && !app.fonts.getFontsByPostScriptName(params.font).length) {
    fail("FONT_NOT_FOUND", 'No installed font has the PostScript name "' + params.font + '". Use list_fonts.');
  }
  if (has(params.text)) doc.text = params.text.replace(/\r?\n/g, "\r");
  if (has(params.font)) doc.font = params.font;
  if (has(params.size)) doc.fontSize = params.size;
  if (has(params.color)) {
    doc.applyFill = true;
    doc.fillColor = params.color;
  }
  if (has(params.strokeColor)) {
    doc.applyStroke = true;
    doc.strokeColor = params.strokeColor;
    if (!has(params.strokeWidth)) doc.strokeWidth = 2;
  }
  if (has(params.strokeWidth)) {
    doc.applyStroke = params.strokeWidth > 0;
    if (params.strokeWidth > 0) doc.strokeWidth = params.strokeWidth;
  }
  if (has(params.tracking)) doc.tracking = params.tracking;
  if (has(params.leading)) doc.leading = params.leading;
  if (has(params.align)) doc.justification = ParagraphJustification[params.align.toUpperCase() + "_JUSTIFY"];
  property.setValue(doc);
  if (params.centerAnchor) {
    var box = layer.sourceRectAtTime(layer.inPoint, false);
    layer.property("ADBE Transform Group").property("ADBE Anchor Point").setValue([box.left + box.width / 2, box.top + box.height / 2]);
  }
  var bounds = layer.sourceRectAtTime(layer.inPoint, false);
  var out = describeText(property.value);
  out.layerId = layer.id;
  out.bounds = { left: bounds.left, top: bounds.top, width: bounds.width, height: bounds.height };
  return out;
};

commands.list_fonts = function (params) {
  if (!app.fonts) fail("UNSUPPORTED", "Listing fonts needs After Effects 24 or later");
  var query = params.query.toLowerCase();
  var fonts = [];
  var total = 0;
  // allFonts holds one list of fonts per family.
  // Reading the list from After Effects is slow, so do it once.
  var families = app.fonts.allFonts;
  for (var f = 0; f < families.length; f++) {
    var family = families[f];
    for (var i = 0; i < family.length; i++) {
      var font = family[i];
      if ((font.familyName + " " + font.styleName + " " + font.postScriptName).toLowerCase().indexOf(query) < 0) continue;
      total++;
      if (fonts.length < params.limit) fonts.push({ font: font.postScriptName, family: font.familyName, style: font.styleName });
    }
  }
  return { total: total, fonts: fonts };
};

// ---------------------------------------------------------------- shapes and masks

function makeShape(spec) {
  var shape = new Shape();
  shape.vertices = spec.vertices;
  if (spec.inTangents) shape.inTangents = spec.inTangents;
  if (spec.outTangents) shape.outTangents = spec.outTangents;
  shape.closed = spec.closed !== false;
  return shape;
}

/** Rectangle or ellipse as a path, for masks. */
function boxPath(kind, center, size) {
  var x = size[0] / 2;
  var y = size[1] / 2;
  var cx = center[0];
  var cy = center[1];
  if (kind === "rectangle") return { vertices: [[cx - x, cy - y], [cx + x, cy - y], [cx + x, cy + y], [cx - x, cy + y]] };
  var kx = x * 0.5522847498;
  var ky = y * 0.5522847498;
  return {
    vertices: [[cx, cy - y], [cx + x, cy], [cx, cy + y], [cx - x, cy]],
    inTangents: [[-kx, 0], [0, -ky], [kx, 0], [0, ky]],
    outTangents: [[kx, 0], [0, ky], [-kx, 0], [0, -ky]]
  };
}

commands.add_shape = function (params) {
  var layer = layersById([params.layerId])[0];
  if (!(layer instanceof ShapeLayer)) fail("INVALID_INPUT", '"' + layer.name + '" is not a shape layer');
  var root = layer.property("ADBE Root Vectors Group");
  var index = root.addProperty("ADBE Vector Group").propertyIndex;
  if (has(params.name)) root.property(index).name = params.name;

  // Adding a property can make earlier references invalid, so look the group up each time.
  function add(matchName) {
    return root.property(index).property("ADBE Vectors Group").addProperty(matchName);
  }

  var shape;
  if (params.kind === "rectangle") {
    shape = add("ADBE Vector Shape - Rect");
    shape.property("ADBE Vector Rect Size").setValue(params.size);
    shape.property("ADBE Vector Rect Roundness").setValue(params.roundness || 0);
  } else if (params.kind === "ellipse") {
    shape = add("ADBE Vector Shape - Ellipse");
    shape.property("ADBE Vector Ellipse Size").setValue(params.size);
  } else if (params.kind === "path") {
    shape = add("ADBE Vector Shape - Group");
    shape.property("ADBE Vector Shape").setValue(makeShape(params.path));
  } else {
    shape = add("ADBE Vector Shape - Star");
    shape.property("ADBE Vector Star Type").setValue(params.kind === "star" ? 1 : 2);
    shape.property("ADBE Vector Star Points").setValue(params.points || 5);
    shape.property("ADBE Vector Star Outer Radius").setValue(params.radius);
    if (params.kind === "star") shape.property("ADBE Vector Star Inner Radius").setValue(params.innerRadius || params.radius / 2);
  }
  if (params.trimPaths) add("ADBE Vector Filter - Trim");
  if (has(params.stroke)) {
    var stroke = add("ADBE Vector Graphic - Stroke");
    stroke.property("ADBE Vector Stroke Color").setValue(params.stroke);
    stroke.property("ADBE Vector Stroke Width").setValue(params.strokeWidth);
  }
  if (has(params.fill)) add("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue(params.fill);
  var transform = root.property(index).property("ADBE Vector Transform Group");
  if (has(params.position)) transform.property("ADBE Vector Position").setValue(params.position);
  if (has(params.rotation)) transform.property("ADBE Vector Rotation").setValue(params.rotation);
  return { layerId: layer.id, name: root.property(index).name, path: pathOf(root.property(index)), properties: childList(root.property(index), 3) };
};

commands.add_mask = function (params) {
  var layer = layersById([params.layerId])[0];
  var masks = layer.property("ADBE Mask Parade");
  if (!masks) fail("INVALID_INPUT", '"' + layer.name + '" cannot have masks');
  var spec = params.path;
  if (params.kind !== "path") spec = boxPath(params.kind, params.center, params.size);
  var index = masks.addProperty("ADBE Mask Atom").propertyIndex;
  var mask = masks.property(index);
  mask.property("ADBE Mask Shape").setValue(makeShape(spec));
  mask.maskMode = MaskMode[params.mode.toUpperCase()];
  mask.inverted = params.inverted;
  if (has(params.feather)) mask.property("ADBE Mask Feather").setValue([params.feather, params.feather]);
  if (has(params.opacity)) mask.property("ADBE Mask Opacity").setValue(params.opacity);
  if (has(params.expansion)) mask.property("ADBE Mask Offset").setValue(params.expansion);
  if (has(params.name)) mask.name = params.name;
  return { layerId: layer.id, name: mask.name, path: pathOf(mask) };
};
