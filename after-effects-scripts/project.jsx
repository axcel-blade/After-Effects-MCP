// Project, item and composition commands.

commands.status = function () {
  var project = app.project;
  var out = { version: app.version, language: app.isoLanguage, project: null, unsavedChanges: project.dirty, items: project.numItems };
  if (project.file) out.project = project.file.fsName;
  out.bitsPerChannel = project.bitsPerChannel;
  if (project.activeItem instanceof CompItem) out.openComposition = describeComp(project.activeItem);
  return out;
};

/** Closes the open project. Unsaved work is given up only when the call says so. */
function closeProject(params) {
  if (app.project.dirty && !params.discardChanges) {
    fail("UNSAVED_CHANGES", "The open project has unsaved changes. Save it with save_project, or ask the user and pass discardChanges: true.");
  }
  app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES);
}

commands.create_project = function (params) {
  closeProject(params);
  app.newProject();
  app.project.expressionEngine = "javascript-1.0";
  app.project.save(new File(params.path));
  return commands.status();
};

commands.open_project = function (params) {
  closeProject(params);
  if (!app.open(new File(params.path))) fail("OPEN_FAILED", "After Effects did not open the project");
  return commands.status();
};

commands.save_project = function (params) {
  if (params.path) app.project.save(new File(params.path));
  else if (!app.project.file) fail("INVALID_INPUT", "The project was never saved. Give a path.");
  else app.project.save();
  if (app.project.dirty) fail("SAVE_FAILED", "After Effects did not save the project");
  return { project: app.project.file.fsName };
};

commands.list_items = function (params) {
  var found = [];
  var total = 0;
  var query = has(params.query) ? params.query.toLowerCase() : "";
  for (var i = 1; i <= app.project.numItems; i++) {
    var item = app.project.item(i);
    if (query && item.name.toLowerCase().indexOf(query) < 0) continue;
    if (has(params.type) && itemType(item) !== params.type) continue;
    if (has(params.folderId) && item.parentFolder.id !== folderById(params.folderId).id) continue;
    total++;
    if (total > params.offset && found.length < params.limit) found.push(describeItem(item));
  }
  return { total: total, items: found };
};

commands.import_files = function (params) {
  var folder = folderById(params.folderId);
  var items = [];
  var failed = [];
  for (var i = 0; i < params.paths.length; i++) {
    try {
      var options = new ImportOptions(new File(params.paths[i]));
      if (params.imageSequence) options.sequence = true;
      if (params.as) {
        var type = ImportAsType[params.as];
        if (!options.canImportAs(type)) fail("IMPORT_FAILED", "This file cannot be imported that way");
        options.importAs = type;
      }
      var item = app.project.importFile(options);
      item.parentFolder = folder;
      items.push(describeItem(item));
    } catch (e) {
      failed.push({ path: params.paths[i], error: e.message });
    }
  }
  if (!items.length) fail("IMPORT_FAILED", failed[0].path + ": " + failed[0].error);
  var out = { items: items };
  if (failed.length) out.failed = failed;
  return out;
};

commands.create_folder = function (params) {
  var parent = folderById(params.parentId);
  var folder = app.project.items.addFolder(params.name);
  folder.parentFolder = parent;
  return describeItem(folder);
};

commands.update_item = function (params) {
  var item = itemById(params.id);
  if (has(params.folderId)) {
    var folder = folderById(params.folderId);
    for (var up = folder; up && up.id !== app.project.rootFolder.id; up = up.parentFolder) {
      if (up.id === item.id) fail("INVALID_INPUT", "A folder cannot be moved into itself");
    }
    item.parentFolder = folder;
  }
  if (has(params.path)) {
    if (itemType(item) !== "footage") fail("INVALID_INPUT", '"' + item.name + '" is not a media file');
    item.replace(new File(params.path));
  }
  if (has(params.frameRate)) {
    if (itemType(item) !== "footage") fail("INVALID_INPUT", "Use update_composition for a composition's frame rate");
    item.mainSource.conformFrameRate = params.frameRate;
  }
  if (has(params.name)) item.name = params.name;
  if (has(params.comment)) item.comment = params.comment;
  if (has(params.label)) item.label = params.label;
  return describeItem(item);
};

commands.delete_items = function (params) {
  var names = [];
  var i;
  for (i = 0; i < params.ids.length; i++) names.push(itemById(params.ids[i]).name);
  for (i = 0; i < params.ids.length; i++) {
    // An item inside a folder that was just deleted is already gone.
    for (var n = app.project.numItems; n >= 1; n--) {
      if (app.project.item(n).id === params.ids[i]) {
        app.project.item(n).remove();
        break;
      }
    }
  }
  return { deleted: names };
};

function setCompFields(comp, params) {
  if (has(params.width)) comp.width = params.width;
  if (has(params.height)) comp.height = params.height;
  if (has(params.frameRate)) comp.frameRate = params.frameRate;
  if (has(params.duration)) comp.duration = params.duration;
  if (has(params.background)) comp.bgColor = params.background;
  if (has(params.motionBlur)) comp.motionBlur = params.motionBlur;
  if (has(params.workArea)) {
    var end = params.workArea.start + params.workArea.duration;
    if (end > comp.duration + comp.frameDuration / 2) fail("INVALID_INPUT", "The work area ends after the composition");
    // After Effects keeps the end when the start changes, and ignores a start after the end.
    comp.workAreaStart = 0;
    comp.workAreaDuration = comp.duration;
    comp.workAreaStart = params.workArea.start;
    comp.workAreaDuration = Math.min(params.workArea.duration, comp.duration - params.workArea.start);
  }
  if (has(params.time)) comp.time = params.time;
}

commands.create_composition = function (params) {
  var folder = folderById(params.folderId);
  var comp = app.project.items.addComp(params.name, params.width, params.height, 1, params.duration, params.frameRate);
  comp.parentFolder = folder;
  if (has(params.background)) comp.bgColor = params.background;
  comp.openInViewer();
  return describeComp(comp);
};

commands.update_composition = function (params) {
  var comp = compById(params.compId);
  setCompFields(comp, params);
  if (has(params.name)) comp.name = params.name;
  return describeComp(comp);
};

commands.duplicate_composition = function (params) {
  var copy = compById(params.compId).duplicate();
  if (has(params.name)) copy.name = params.name;
  return describeComp(copy);
};

commands.open_composition = function (params) {
  var comp = compById(params.compId);
  comp.openInViewer();
  return describeComp(comp);
};

commands.get_composition = function (params) {
  var comp = compById(params.compId);
  var layers = [];
  for (var i = params.offset + 1; i <= comp.numLayers && layers.length < params.limit; i++) layers.push(describeLayer(comp.layer(i)));
  var selected = [];
  for (var s = 0; s < comp.selectedLayers.length; s++) selected.push(comp.selectedLayers[s].id);
  return { composition: describeComp(comp), layers: layers, selectedLayerIds: selected };
};
