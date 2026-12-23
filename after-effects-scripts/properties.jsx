// Properties, keyframes, expressions, effects and markers.

/** A path step is a display name, a match name, or "#2" for the second property in its group. */
function findProperty(layer, path) {
  var at = layer;
  for (var i = 0; i < path.length; i++) {
    var step = path[i];
    var next = null;
    try {
      next = /^#\d+$/.test(step) ? at.property(Number(step.slice(1))) : at.property(step);
    } catch (e) {
      next = null;
    }
    if (!next) fail("PROPERTY_NOT_FOUND", '"' + at.name + '" has no property "' + step + '". Use list_properties.');
    at = next;
  }
  return at;
}

function leafProperty(layer, path) {
  var property = findProperty(layer, path);
  if (property.propertyType !== PropertyType.PROPERTY) fail("INVALID_INPUT", '"' + property.name + '" is a group. Give the path of a property in it.');
  return property;
}

/** Match names do not depend on the language, but children of an indexed group can share one. */
function pathOf(property) {
  var path = [];
  for (var at = property; at.parentProperty; at = at.parentProperty) {
    path.unshift(at.parentProperty.propertyType === PropertyType.INDEXED_GROUP ? "#" + at.propertyIndex : at.matchName);
  }
  return path;
}

var VALUE_TYPES = ["NO_VALUE", "ThreeD_SPATIAL", "ThreeD", "TwoD_SPATIAL", "TwoD", "OneD", "COLOR", "CUSTOM_VALUE", "MARKER", "LAYER_INDEX", "MASK_INDEX", "SHAPE", "TEXT_DOCUMENT"];

function valueType(property) {
  return enumName(PropertyValueType, VALUE_TYPES, property.propertyValueType);
}

/** Some effects have properties, such as Channel Range, whose value After Effects refuses to read. */
function isReadable(property) {
  var type = property.propertyValueType;
  return type !== PropertyValueType.NO_VALUE && type !== PropertyValueType.CUSTOM_VALUE && type !== PropertyValueType.MARKER;
}

/** A value as JSON. */
function readValue(property, value) {
  switch (property.propertyValueType) {
    case PropertyValueType.SHAPE:
      return { vertices: value.vertices, inTangents: value.inTangents, outTangents: value.outTangents, closed: value.closed };
    case PropertyValueType.TEXT_DOCUMENT:
      return describeText(value);
  }
  return value;
}

function describeProperty(property) {
  var out = { name: property.name, path: pathOf(property) };
  if (property.propertyType !== PropertyType.PROPERTY) {
    out.group = true;
    out.children = property.numProperties;
    if (property.canSetEnabled && !property.enabled) out.enabled = false;
    return out;
  }
  out.type = valueType(property);
  if (isReadable(property)) out.value = readValue(property, property.value);
  if (property.numKeys) out.keyframes = property.numKeys;
  if (property.canSetExpression && property.expression) out.expression = property.expression;
  if (property.hasMin) out.min = property.minValue;
  if (property.hasMax) out.max = property.maxValue;
  return out;
}

function childList(group, depth, onlyModified, out) {
  out = out || [];
  for (var i = 1; i <= group.numProperties && out.length < 400; i++) {
    var child = group.property(i);
    if (onlyModified && !child.isModified) continue;
    if (child.propertyType === PropertyType.PROPERTY && child.propertyValueType === PropertyValueType.NO_VALUE) continue;
    out.push(describeProperty(child));
    if (child.propertyType !== PropertyType.PROPERTY && depth > 1) childList(child, depth - 1, onlyModified, out);
  }
  return out;
}

commands.list_properties = function (params) {
  var layer = layerById(params.layerId);
  var group = params.path.length ? findProperty(layer, params.path) : layer;
  if (group !== layer && group.propertyType === PropertyType.PROPERTY) return { properties: [describeProperty(group)] };
  var properties = childList(group, params.depth, params.onlyModified);
  var out = { properties: properties };
  if (properties.length >= 400) out.truncated = true;
  return out;
};

function interpolationName(type) {
  if (type === KeyframeInterpolationType.LINEAR) return "linear";
  return type === KeyframeInterpolationType.HOLD ? "hold" : "bezier";
}

commands.get_property = function (params) {
  var property = leafProperty(layerById(params.layerId), params.path);
  var out = describeProperty(property);
  if (has(params.time) && isReadable(property)) out.valueAtTime = readValue(property, property.valueAtTime(params.time, false));
  if (property.numKeys) {
    out.keyframes = [];
    for (var i = 1; i <= property.numKeys; i++) {
      out.keyframes.push({
        time: property.keyTime(i),
        value: isReadable(property) ? readValue(property, property.keyValue(i)) : undefined,
        "in": interpolationName(property.keyInInterpolationType(i)),
        "out": interpolationName(property.keyOutInterpolationType(i))
      });
    }
  }
  return out;
};

/** Turns JSON into the kind of value the property needs. */
function toValue(property, value) {
  if (property.propertyValueType === PropertyValueType.SHAPE) {
    if (!value || !value.vertices) fail("INVALID_INPUT", '"' + property.name + '" needs a path: { vertices, inTangents, outTangents, closed }');
    return makeShape(value);
  }
  if (property.propertyValueType === PropertyValueType.TEXT_DOCUMENT) {
    if (typeof value !== "string") fail("INVALID_INPUT", '"' + property.name + '" needs a text');
    var doc = property.value;
    doc.text = value.replace(/\r?\n/g, "\r");
    return doc;
  }
  if (typeof value === "string" || (value && value.vertices)) fail("INVALID_INPUT", '"' + property.name + '" needs a number or a list of numbers');
  if (!isReadable(property)) fail("UNSUPPORTED", 'Scripts cannot set "' + property.name + '"');
  if (typeof value === "boolean") return value ? 1 : 0;
  return value;
}

commands.set_properties = function (params) {
  var out = [];
  var i;
  var targets = [];
  for (i = 0; i < params.changes.length; i++) {
    var change = params.changes[i];
    var property = leafProperty(layersById([change.layerId])[0], change.path);
    if (property.numKeys > 0) fail("HAS_KEYFRAMES", '"' + property.name + '" is animated. Use set_keyframes or delete_keyframes.');
    targets.push({ property: property, value: toValue(property, change.value) });
  }
  for (i = 0; i < targets.length; i++) targets[i].property.setValue(targets[i].value);
  for (i = 0; i < targets.length; i++) out.push(describeProperty(targets[i].property));
  return { properties: out };
};

function easeList(property, influence) {
  var count = 1;
  if (property.propertyValueType === PropertyValueType.TwoD) count = 2;
  if (property.propertyValueType === PropertyValueType.ThreeD) count = 3;
  var list = [];
  for (var i = 0; i < count; i++) list.push(new KeyframeEase(0, influence));
  return list;
}

commands.set_keyframes = function (params) {
  var property = leafProperty(layersById([params.layerId])[0], params.path);
  if (!property.canVaryOverTime) fail("INVALID_INPUT", '"' + property.name + '" cannot be animated');
  var values = [];
  var i;
  for (i = 0; i < params.keyframes.length; i++) values.push(toValue(property, params.keyframes[i].value));
  if (params.replace) while (property.numKeys > 0) property.removeKey(property.numKeys);
  for (i = 0; i < values.length; i++) property.setValueAtTime(params.keyframes[i].time, values[i]);

  var spatial = property.propertyValueType === PropertyValueType.TwoD_SPATIAL || property.propertyValueType === PropertyValueType.ThreeD_SPATIAL;
  for (i = 0; i < params.keyframes.length; i++) {
    var keyframe = params.keyframes[i];
    var key = property.nearestKeyIndex(keyframe.time);
    var type = KeyframeInterpolationType.LINEAR;
    if (keyframe.interpolation === "hold") type = KeyframeInterpolationType.HOLD;
    if (keyframe.interpolation === "ease") type = KeyframeInterpolationType.BEZIER;
    if (property.isInterpolationTypeValid(type)) {
      if (keyframe.interpolation === "ease") {
        var ease = easeList(property, keyframe.influence);
        property.setTemporalEaseAtKey(key, ease, ease);
      }
      property.setInterpolationTypeAtKey(key, type, type);
    }
    if (spatial && params.straightPath) {
      var zero = property.propertyValueType === PropertyValueType.TwoD_SPATIAL ? [0, 0] : [0, 0, 0];
      property.setSpatialAutoBezierAtKey(key, false);
      property.setSpatialContinuousAtKey(key, false);
      property.setSpatialTangentsAtKey(key, zero, zero);
    }
  }
  return commands.get_property(params);
};

commands.delete_keyframes = function (params) {
  var property = leafProperty(layersById([params.layerId])[0], params.path);
  var half = property.propertyGroup(property.propertyDepth).containingComp.frameDuration / 2;
  var deleted = 0;
  for (var i = property.numKeys; i >= 1; i--) {
    var remove = !has(params.times);
    for (var t = 0; !remove && t < params.times.length; t++) remove = Math.abs(property.keyTime(i) - params.times[t]) < half;
    if (remove) {
      property.removeKey(i);
      deleted++;
    }
  }
  return { deleted: deleted, property: describeProperty(property) };
};

commands.set_expression = function (params) {
  var property = leafProperty(layersById([params.layerId])[0], params.path);
  if (!property.canSetExpression) fail("INVALID_INPUT", '"' + property.name + '" cannot have an expression');
  if (params.expression && app.project.expressionEngine !== "javascript-1.0") {
    fail("EXPRESSION_ENGINE", "This project uses the legacy ExtendScript expression engine. Change it to JavaScript in File > Project Settings > Expressions.");
  }
  var before = property.expression;
  var wasEnabled = property.expressionEnabled;
  var error = "";
  try {
    property.expression = params.expression;
    // Reading a value makes After Effects run the expression.
    if (params.expression) property.valueAtTime(0, false);
    error = property.expressionError;
  } catch (e) {
    error = property.expressionError || e.message;
  }
  if (params.expression && error) {
    try {
      property.expression = before;
      if (before) property.expressionEnabled = wasEnabled;
    } catch (ignored) {
      // The old expression was broken too.
    }
    fail("EXPRESSION_ERROR", error);
  }
  return describeProperty(property);
};

commands.update_property = function (params) {
  var property = findProperty(layersById([params.layerId])[0], params.path);
  if (has(params.enabled)) {
    if (!property.canSetEnabled) fail("INVALID_INPUT", '"' + property.name + '" cannot be turned on or off');
    property.enabled = params.enabled;
  }
  if (has(params.name)) property.name = params.name;
  return describeProperty(property);
};

commands.remove_property = function (params) {
  var property = findProperty(layersById([params.layerId])[0], params.path);
  if (!property.parentProperty || property.parentProperty.propertyType !== PropertyType.INDEXED_GROUP) {
    fail("INVALID_INPUT", '"' + property.name + '" is a built-in part of the layer. Only effects, masks, shapes and text animators can be removed.');
  }
  var name = property.name;
  property.remove();
  return { removed: name };
};

// ---------------------------------------------------------------- effects

commands.list_effects = function (params) {
  var query = params.query.toLowerCase();
  var effects = [];
  var total = 0;
  // Reading the list from After Effects is slow, so do it once.
  var all = app.effects;
  for (var i = 0; i < all.length; i++) {
    var effect = all[i];
    // Effects without a category are hidden in After Effects.
    if (!effect.category) continue;
    if ((effect.displayName + " " + effect.matchName + " " + effect.category).toLowerCase().indexOf(query) < 0) continue;
    total++;
    if (effects.length < params.limit) effects.push({ name: effect.displayName, matchName: effect.matchName, category: effect.category });
  }
  return { total: total, effects: effects };
};

commands.apply_effect = function (params) {
  var layer = layersById([params.layerId])[0];
  var parade = layer.property("ADBE Effect Parade");
  if (!parade) fail("INVALID_INPUT", '"' + layer.name + '" cannot have effects');
  if (!parade.canAddProperty(params.effect)) fail("EFFECT_NOT_FOUND", 'There is no effect "' + params.effect + '" for this layer. Use list_effects.');
  var index = parade.addProperty(params.effect).propertyIndex;
  var effect = parade.property(index);
  if (has(params.name)) effect.name = params.name;
  return { layerId: layer.id, name: effect.name, path: pathOf(effect), properties: childList(effect, 1) };
};

// ---------------------------------------------------------------- markers

function markerProperty(params) {
  if (has(params.layerId)) return layersById([params.layerId])[0].property("ADBE Marker");
  return compById(params.compId).markerProperty;
}

function describeMarkers(property) {
  var markers = [];
  for (var i = 1; i <= property.numKeys; i++) {
    var value = property.keyValue(i);
    var marker = { time: property.keyTime(i), comment: value.comment };
    if (value.duration) marker.duration = value.duration;
    if (value.chapter) marker.chapter = value.chapter;
    if (value.label) marker.label = value.label;
    markers.push(marker);
  }
  return { markers: markers };
}

commands.list_markers = function (params) {
  return describeMarkers(has(params.layerId) ? layerById(params.layerId).property("ADBE Marker") : markerProperty(params));
};

commands.add_markers = function (params) {
  var property = markerProperty(params);
  for (var i = 0; i < params.markers.length; i++) {
    var spec = params.markers[i];
    var value = new MarkerValue(spec.comment);
    if (has(spec.duration)) value.duration = spec.duration;
    if (has(spec.chapter)) value.chapter = spec.chapter;
    if (has(spec.label)) value.label = spec.label;
    property.setValueAtTime(spec.time, value);
  }
  return describeMarkers(property);
};

commands.delete_markers = function (params) {
  var property = markerProperty(params);
  for (var i = property.numKeys; i >= 1; i--) {
    for (var t = 0; t < params.times.length; t++) {
      if (Math.abs(property.keyTime(i) - params.times[t]) < 0.001) {
        property.removeKey(i);
        break;
      }
    }
  }
  return describeMarkers(property);
};
