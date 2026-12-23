# Architecture

```
AI client ──stdio──> MCP server (Node.js) ──files in ~/.after-effects-mcp/bridge──> bridge script ──> After Effects
```

After Effects can be controlled only by scripts that run inside it. The bridge script is one ExtendScript file in After Effects' own
`Scripts/Startup` folder, so it starts with After Effects. Sending a script from outside for each call is not used, because After Effects
asks the user to confirm every one. The two sides exchange files, which needs no network port.

## A call, step by step

1. The server checks the input against the tool's schema and writes `requests/<id>.json`.
2. The script looks for requests every 100 ms with `app.scheduleTask`. It claims one by deleting the file, then runs the command.
3. It writes `responses/<id>.json`, which the server reads and deletes.

Both sides write to a temporary file and rename it, so neither reads a half-written one. The script also writes `status.json` every
2 seconds. The server uses it to tell whether the script is running and speaks the same protocol version.

If a call times out, the server deletes the request. If that works, After Effects never started it, and the error is `TIMEOUT`.
If the file is already gone, the script has it, and the error is `OUTCOME_UNKNOWN`.

## Rendering

After Effects does nothing else while it renders. The script therefore answers with a job id first, marks `status.json` as busy, renders,
and writes the result to `jobs/<id>.json`. The server waits 25 seconds for that file, then hands the job id to the client for `job_status`.

## Changes

Each call that changes something is one step in **Edit > Undo**. Items and layers are found by After Effects' own ids, which stay the same
when something moves. Properties are found by a path of match names, which do not depend on After Effects' language.

Security is covered in [SECURITY.md](SECURITY.md).

## Code

| Path | Contents |
|---|---|
| `src/index.ts`, `src/server.ts` | Command line entry and MCP server |
| `src/config/` | Settings |
| `src/after-effects/` | File bridge, and building and installing the script |
| `src/mcp/tools/` | Tools, one file per area |
| `src/schemas/` | Input types that several tools share |
| `src/utils/` | Path checks and reading previews |
| `after-effects-scripts/` | The script's source: `bridge.jsx` runs the loop, `common.jsx` holds helpers, and `project.jsx`, `layers.jsx`, `properties.jsx` and `output.jsx` hold the commands. The build joins them into `dist/after-effects-mcp.jsx`. |
