# Test report

- **Date:** 2026-12-23
- **Environment:** Windows 11 Pro, Node.js 26.3.1

## Automated checks

| Check | Result |
|---|---|
| Type check, lint and build | Pass |
| 32 tests against a simulated After Effects ([TESTING.md](TESTING.md)) | Pass |
| The built server starts and lists 41 tools | Pass |

## Problems found in After Effects and fixed

| Problem | Now |
|---|---|
| The bridge script did not load: ExtendScript ends a regular expression at an unescaped `/` inside brackets | Loads. Covered by a unit test. |

## Not tested

- **Every tool in the real After Effects.** After Effects 27.0.1 is installed, but its scripts were not yet allowed to write files.
- Installing from the release ZIP, and anything on macOS except the syntax of its scripts.
