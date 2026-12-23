// Frames and rendering.

commands.get_frames = function (params) {
  var comp = compById(params.compId);
  var times = params.times || [comp.time];
  var factor = Math.max(1, Math.floor(Math.max(comp.width, comp.height) / params.size));
  var before = comp.resolutionFactor;
  var frames = [];
  try {
    comp.resolutionFactor = [factor, factor];
    for (var i = 0; i < times.length; i++) {
      if (times[i] >= comp.duration) {
        frames.push({ at: times[i], error: "After the end of the composition" });
        continue;
      }
      var file = new File(params.folder + "/" + i + ".png");
      comp.saveFrameToPng(times[i], file);
      frames.push({ at: times[i], path: file.fsName });
    }
  } finally {
    comp.resolutionFactor = before;
  }
  return { composition: comp.name, width: comp.width, height: comp.height, frames: frames };
};

function visibleTemplates(list) {
  var out = [];
  for (var i = 0; i < list.length; i++) if (list[i].indexOf("_HIDDEN") !== 0) out.push(list[i]);
  return out;
}

function contains(list, value) {
  for (var i = 0; i < list.length; i++) if (list[i] === value) return true;
  return false;
}

commands.list_render_templates = function () {
  // Templates can only be read from a queued composition, so queue one for a moment.
  var comp = app.project.items.addComp("After Effects MCP", 16, 16, 1, 1, 25);
  try {
    var item = app.project.renderQueue.items.add(comp);
    var out = { renderSettings: visibleTemplates(item.templates), outputModules: visibleTemplates(item.outputModule(1).templates) };
    item.remove();
    return out;
  } finally {
    comp.remove();
  }
};

/** Queues the render and returns the work that is done after the server got its answer. */
commands.render_composition = function (params, later) {
  var comp = compById(params.compId);
  var queue = app.project.renderQueue;
  if (queue.rendering) fail("BUSY", "After Effects is already rendering");
  var item = queue.items.add(comp);
  try {
    if (has(params.renderSettings)) {
      if (!contains(item.templates, params.renderSettings)) fail("INVALID_INPUT", 'No render settings template "' + params.renderSettings + '". Use list_render_templates.');
      item.applyTemplate(params.renderSettings);
    }
    if (!contains(item.outputModule(1).templates, params.outputModule)) {
      fail("INVALID_INPUT", 'No output module template "' + params.outputModule + '". Use list_render_templates.');
    }
    item.outputModule(1).applyTemplate(params.outputModule);
    item.outputModule(1).file = new File(params.path);
    var start = has(params.range) ? params.range.start : 0;
    var duration = has(params.range) ? params.range.duration : comp.duration;
    if (start + duration > comp.duration + comp.frameDuration / 2) fail("INVALID_INPUT", "The range ends after the composition");
    item.timeSpanStart = start;
    item.timeSpanDuration = duration;
  } catch (e) {
    item.remove();
    throw e;
  }

  later(function () {
    // Leave the user's own queued renders alone.
    var paused = [];
    for (var i = 1; i <= queue.numItems; i++) {
      var other = queue.item(i);
      if (other.status === RQItemStatus.QUEUED && other.index !== item.index) {
        other.render = false;
        paused.push(other);
      }
    }
    try {
      var started = new Date().getTime();
      queue.render();
      if (item.status !== RQItemStatus.DONE) {
        fail("RENDER_FAILED", item.status === RQItemStatus.USER_STOPPED ? "The render was stopped in After Effects" : "After Effects did not finish the render");
      }
      return { path: item.outputModule(1).file.fsName, seconds: Math.round((new Date().getTime() - started) / 1000) };
    } finally {
      for (var p = 0; p < paused.length; p++) paused[p].render = true;
      item.remove();
    }
  });
  return { composition: comp.name };
};
