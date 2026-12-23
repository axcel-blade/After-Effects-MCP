// The loop: looks for request files, runs their commands and writes the answers.

var PROTOCOL = 1;
var POLL_MS = 100;
var HEARTBEAT_MS = 2000;
/** How long to wait after After Effects refused to write a file. */
var RETRY_MS = 10000;
/** Commands that change nothing, so they need no undo step. */
var READ_ONLY = {
  status: true, list_items: true, get_composition: true, list_properties: true, get_property: true, list_fonts: true,
  list_effects: true, list_markers: true, save_project: true, create_project: true, open_project: true, render_composition: true
};

var home = $.getenv("USERPROFILE") || $.getenv("HOME") || Folder("~").fsName;
var root = home + "/.after-effects-mcp/bridge";
var lastBeat = 0;
var pausedUntil = 0;
var running = false;

function makeFolder(path) {
  var folder = new Folder(path);
  if (!folder.exists) folder.create();
  return folder;
}

function writeText(path, text) {
  var file = new File(path);
  file.encoding = "UTF-8";
  if (!file.open("w")) return false;
  file.write(text);
  return file.close();
}

/** Writes to a temporary file and renames it, so the server never reads half an answer. */
function writeAnswer(folder, id, answer) {
  var temp = folder + "/" + id + ".tmp";
  if (!writeText(temp, stringify(answer))) return;
  var target = new File(folder + "/" + id + ".json");
  if (target.exists) target.remove();
  new File(temp).rename(id + ".json");
}

function beat(busy) {
  lastBeat = new Date().getTime();
  var status = { protocol: PROTOCOL, time: lastBeat / 1000, version: app.version };
  if (busy) status.busy = busy;
  return writeText(root + "/status.json", stringify(status));
}

function attempt(run) {
  // Without this, a missing font or file would open a dialog and stop everything.
  app.beginSuppressDialogs();
  try {
    return { ok: true, result: run() };
  } catch (e) {
    return { ok: false, error: { code: e.mcpCode || "AFTER_EFFECTS_ERROR", message: String(e.message || e) } };
  } finally {
    app.endSuppressDialogs(false);
  }
}

function runRequest(id, request) {
  var job = null;
  if (!commands.hasOwnProperty(request.command)) {
    writeAnswer(root + "/responses", id, { ok: false, error: { code: "UNKNOWN_COMMAND", message: "Unknown command " + request.command } });
    return;
  }
  var undoable = !READ_ONLY[request.command];
  if (undoable) app.beginUndoGroup("After Effects MCP: " + request.command.replace(/_/g, " "));
  var answer;
  try {
    answer = attempt(function () {
      return commands[request.command](request.params, function (work) {
        job = work;
      });
    });
  } finally {
    if (undoable) app.endUndoGroup();
  }
  if (answer.ok && job) {
    answer.result.jobId = id;
    beat("rendering");
  }
  writeAnswer(root + "/responses", id, answer);
  if (answer.ok && job) {
    writeAnswer(root + "/jobs", id, attempt(job));
    beat();
  }
}

function tick() {
  // A dialog or a render can let the next task start before this one is done.
  if (running || new Date().getTime() < pausedUntil) return;
  running = true;
  try {
    if (new Date().getTime() - lastBeat >= HEARTBEAT_MS) {
      makeFolder(root + "/responses");
      makeFolder(root + "/jobs");
      // Set first, because a refused write can also throw.
      pausedUntil = new Date().getTime() + RETRY_MS;
      if (!beat()) return;
      pausedUntil = 0;
    }
    var files = makeFolder(root + "/requests").getFiles("*.json");
    files.sort(function (a, b) {
      return a.name < b.name ? -1 : 1;
    });
    for (var i = 0; i < files.length; i++) {
      var file = files[i];
      file.encoding = "UTF-8";
      if (!file.open("r")) continue;
      var text = file.read();
      file.close();
      // The server withdraws a request that waited too long by deleting it first.
      if (!file.remove()) continue;
      var id = file.name.replace(/\.json$/, "");
      var request = null;
      try {
        request = parseJson(text);
      } catch (e) {
        writeAnswer(root + "/responses", id, { ok: false, error: { code: "BAD_REQUEST", message: "The request is not valid JSON" } });
        continue;
      }
      if (request.expiresAt * 1000 > new Date().getTime()) runRequest(id, request);
    }
  } finally {
    running = false;
  }
}

// Running the script again replaces the loop that is already there.
if ($.global.afterEffectsMcp) app.cancelTask($.global.afterEffectsMcp.task);
$.global.afterEffectsMcp = {
  tick: function () {
    try {
      tick();
    } catch (e) {
      // An error here would open a dialog every time the task runs. The next run tries again.
    }
  }
};
$.global.afterEffectsMcp.task = app.scheduleTask("$.global.afterEffectsMcp.tick()", POLL_MS, true);
