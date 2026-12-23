# After Effects MCP

[![CI](https://github.com/axcel-blade/After-Effects-MCP/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/axcel-blade/After-Effects-MCP/actions/workflows/ci.yml)
[![CD](https://github.com/axcel-blade/After-Effects-MCP/actions/workflows/cd.yml/badge.svg)](https://github.com/axcel-blade/After-Effects-MCP/actions/workflows/cd.yml)
[![Latest release](https://img.shields.io/github/v/release/axcel-blade/After-Effects-MCP?display_name=tag&logo=github)](https://github.com/axcel-blade/After-Effects-MCP/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-c4f82a)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-20.12%2B-5FA04E?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![pnpm](https://img.shields.io/badge/packaging-pnpm-F69220?logo=pnpm&logoColor=white)](https://pnpm.io/)
[![After Effects](https://img.shields.io/badge/After%20Effects-2022%2B-9999FF)](https://www.adobe.com/products/aftereffects.html)
[![MCP](https://img.shields.io/badge/protocol-MCP-555)](docs/ARCHITECTURE.md)
[![Local only](https://img.shields.io/badge/bridge-local%20files-555)](SECURITY.md)

An MCP server that lets AI assistants (Claude Desktop, Claude Code, Cursor, any MCP client) work in **Adobe After Effects**:
build compositions, animate layers, add text, shapes and effects, look at the frames, and render.

This project is not affiliated with Adobe.

```
AI client ──stdio──> MCP server ──files in ~/.after-effects-mcp──> bridge script ──> After Effects
```

> **New.** Every tool works in After Effects 27 on Windows, but older versions and macOS are untested. Work on a copy of your project, and
> see the [test report](docs/TEST_REPORT.md).

## Install

You need After Effects 2022 or later, Node.js 20.12+ and pnpm.

Windows (PowerShell):

```powershell
irm https://axcel-blade.github.io/After-Effects-MCP/install.ps1 | iex
```

macOS (Terminal):

```bash
curl -fsSL https://axcel-blade.github.io/After-Effects-MCP/install.sh | bash
```

You can also install [from source](docs/INSTALLATION.md#from-source).

The installer adds the bridge script to After Effects and registers the server with the AI clients it finds. Then:

1. The installer asks whether to turn on After Effects' setting **Allow Scripts to Write Files and Access Network**, which the bridge needs. If you
   said no, turn it on in **Preferences > Scripting & Expressions**. Restart After Effects.
2. Restart your AI client and ask: *"Check the After Effects status, then describe the open composition."*

## Tools

| Area | Tools |
|---|---|
| Project | `after_effects_status`, `create_project`, `open_project`, `save_project`, `list_items`, `import_files`, `create_folder`, `update_item`, `delete_items` |
| Compositions | `create_composition`, `update_composition`, `duplicate_composition`, `open_composition`, `get_composition` |
| Layers | `add_layer`, `update_layers`, `duplicate_layers`, `delete_layers`, `split_layer`, `precompose_layers` |
| Text and shapes | `set_text`, `list_fonts`, `add_shape`, `add_mask` |
| Animation | `list_properties`, `get_property`, `set_properties`, `set_keyframes`, `delete_keyframes`, `set_expression`, `update_property`, `remove_property` |
| Effects and markers | `list_effects`, `apply_effect`, `list_markers`, `add_markers`, `delete_markers` |
| Output | `get_frames`, `list_render_templates`, `render_composition`, `job_status` |

Every input is described in [docs/TOOLS.md](docs/TOOLS.md).

## Documentation

- **Start:** [Installation](docs/INSTALLATION.md), [Clients](docs/CLIENTS.md), [Configuration](docs/CONFIGURATION.md), [Examples](docs/EXAMPLES.md), [Troubleshooting](docs/TROUBLESHOOTING.md)
- **Reference:** [Tools](docs/TOOLS.md), [Supported features](docs/SUPPORTED_FEATURES.md), [Limitations](docs/LIMITATIONS.md)
- **Project:** [Architecture](docs/ARCHITECTURE.md), [Security](docs/SECURITY.md), [Development](docs/DEVELOPMENT.md), [Testing](docs/TESTING.md), [Test report](docs/TEST_REPORT.md)
- **Community:** [Contributing](CONTRIBUTING.md), [Support](SUPPORT.md), [Report a vulnerability](SECURITY.md)

## License

[MIT](LICENSE)
