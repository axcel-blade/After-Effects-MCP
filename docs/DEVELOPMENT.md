# Development

```powershell
pnpm install
```

| Command | Purpose |
|---|---|
| `pnpm dev` | Run the server from source, with reload |
| `pnpm build` | Compile `src/` to `dist/`, and join the bridge script into `dist/after-effects-mcp.jsx` |
| `pnpm typecheck`, `pnpm lint` | Static checks. Run `pnpm build` before `pnpm lint`, which also checks the built script. |
| `pnpm test` | All tests that do not need After Effects |
| `pnpm test:e2e` | Checks in the running After Effects ([TESTING.md](TESTING.md)) |
| `pnpm docs:tools` | Regenerate [TOOLS.md](TOOLS.md). CI fails if it is out of date. |
| `pnpm install-bridge` | Build the script and copy it to After Effects' startup folder. `--allow-file-access` also turns on the setting it needs |
| `pnpm pack:release` | Build the release ZIP in `release/`. Run `pnpm build` first. |
| `pnpm smoke` | Check that the built server starts |
| `pnpm --dir site install`, then `pnpm --dir site dev` | Run the install site |

The folders are described in [ARCHITECTURE.md](ARCHITECTURE.md#code).

## Working on the bridge script

After a change, run `pnpm build`, then **File > Scripts > Run Script File** in After Effects and pick `dist/after-effects-mcp.jsx`. It replaces
the running copy, so After Effects does not need a restart. Run `pnpm install-bridge` to keep the change.

The script is ExtendScript, which is ES3 from 1999: no `JSON`, `let`, `Array.prototype.indexOf` or trailing commas. Mixed `&&` and `||` need
brackets, because ExtendScript gives both the same precedence.

## Adding a tool

1. Add a function to `commands` in the matching file in `after-effects-scripts/`. Raise errors with `fail`. If it changes nothing, add it to
   `READ_ONLY` in `bridge.jsx`, so it makes no undo step.
2. Add the tool to the matching file in `src/mcp/tools/`. Check paths with `inputFile` or `outputFile`.
3. Teach `tests/helpers/fake-after-effects.ts` any API it does not know, and add a test to `tests/integration/`.
4. Run `pnpm docs:tools`, add the tool to the README table, and update `CHANGELOG.md`.

If you change the request or response format, raise the protocol number in both `src/after-effects/bridge.ts` and `bridge.jsx`.
