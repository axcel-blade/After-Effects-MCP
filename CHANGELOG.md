# Changelog

## Unreleased

## 1.2.2 — 2026-12-29

- The website shows the steps after installing under both Windows and macOS.

## 1.2.1 — 2026-12-29

- The website shows the After Effects logo letters instead of those of Premiere Pro.
- The website has instructions to uninstall, for Windows and macOS.
- The list of limitations says that macOS is not tested in After Effects.

## 1.2.0 — 2026-12-29

- The installers can remove After Effects MCP again: `-Uninstall` on Windows, `--uninstall` on macOS.

## 1.1.0 — 2026-12-23

### Added

- The macOS installer installs Node.js and pnpm if they are missing. Node.js needs Homebrew.

### Fixed

- The Windows installer now works on a computer with the default PowerShell script policy, where installing pnpm was blocked.
- The Windows installer no longer stops with an error when `python` is only the Microsoft Store placeholder. It now installs Python.
- The installers install pnpm 10, the version the project uses, instead of the newest one.
- The Windows installer keeps the PATH entries of the current session after it installs a program.

## 1.0.1 — 2026-12-23

- Fixed: `apply_effect`, `list_properties` and `get_property` failed for effects with a value that scripts cannot read, such as Hue/Saturation.
- Fixed: a new text layer could take over the style of the text that was selected before, such as its letter spacing.
- `add_shape` now says that a new shape goes behind the earlier ones.

## 1.0.0 — 2026-12-23

- MCP server for After Effects 2022 (22.0) and later with 41 tools: projects and items, compositions, layers, text and fonts, shapes, masks,
  properties, keyframes, expressions, effects, markers, frame previews and rendering.
- Bridge script that runs inside After Effects and carries out the server's requests.
- Long renders continue in the background.
- Setup can turn on the After Effects setting that lets scripts write files, after asking.
- `install-bridge` command, installers for Windows and macOS, and an install site.
