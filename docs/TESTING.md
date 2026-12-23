# Testing

`pnpm test` runs everything that does not need After Effects:

| Folder | What it covers |
|---|---|
| `tests/unit/` | Bridge failures, previews, and building and installing the script |
| `tests/integration/` | The whole path from MCP client to bridge script, against a simulated After Effects |
| `tests/security/` | The folder limits, and requests that are not plain JSON |

The integration tests run the built bridge script. `tests/helpers/fake-after-effects.ts` stands in for After Effects.

## In After Effects

With After Effects open and no unsaved work in it:

```powershell
pnpm build
pnpm test:e2e C:/path/to/sample.mp4
```

This makes a new test project in a temporary folder and uses every tool in it. It stops if the open project has unsaved changes. The frames
and the render stay in the temporary folder, whose path is printed, so you can look at them. Delete it afterwards.

The simulation cannot show how After Effects itself behaves, so run this for every change to the script. When After Effects does something the
simulation does not, teach it to `fake-after-effects.ts` and add a test. Results go in [TEST_REPORT.md](TEST_REPORT.md).
