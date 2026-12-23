# Test report

- **Date:** 2026-12-23
- **Environment:** Windows 11 Pro, Node.js 26.3.1

## Automated checks

| Check | Result |
|---|---|
| Type check, lint and build | Pass |
| 33 tests against a simulated After Effects ([TESTING.md](TESTING.md)) | Pass |
| The built server starts and lists 41 tools | Pass |

## In After Effects

`tests/e2e/live.mjs` ran through the built server against After Effects 27.0.1 with a new project: **all 82 checks passed, and every tool was used.**
The frames from `get_frames` and a frame of the rendered H.264 video were also looked at: shapes, animated text with accents and Japanese,
the feathered mask, trim paths and the video background were right.

Sample file: [Sintel trailer, 480p](https://download.blender.org/durian/trailer/), © Blender Foundation, CC BY 3.0.

Setup was tested with a restart: with After Effects closed and the file access setting off, `install-bridge --allow-file-access` turned it on.
After Effects then started normally, the bridge connected from the Startup folder within 11 seconds, and all 82 checks passed again.

## Problems found in After Effects and fixed

| Problem | Now |
|---|---|
| The bridge script did not load: ExtendScript ends a regular expression at an unescaped `/` inside brackets | Loads. Covered by a unit test. |
| The bridge never connected, because it looked up the file access setting in the wrong preferences file | It tries to write, and tries again every 10 seconds when After Effects refuses |
| `split_layer`, and `update_layers` with only `in`, moved the end of the layer | The end stays. The simulation now behaves like After Effects. |
| `update_composition` ignored the start of the work area | Set. The simulation now behaves like After Effects. |
| `list_effects` took 15 seconds and `list_fonts` 2 seconds | About 0.1 seconds each |

## Not tested

- The installers' question about file access, and turning the setting on under macOS.
- After Effects 2022 to 2026.
- Installing from the release ZIP, and anything on macOS except the syntax of its scripts.
