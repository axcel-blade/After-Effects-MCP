# Installation

## Requirements

| Component | Version |
|---|---|
| After Effects | 2022 (22.0) or later. Tested with 27.0.1. |
| Windows or macOS | Any version your After Effects supports |
| Node.js | 20.12 or later |
| pnpm | 10, through `corepack enable` |

## One-line installer

Read a script before you run it.

Windows (PowerShell):

```powershell
irm https://axcel-blade.github.io/After-Effects-MCP/install.ps1 | iex
```

macOS (Terminal):

```bash
curl -fsSL https://axcel-blade.github.io/After-Effects-MCP/install.sh | bash
```

The installer downloads the latest release, checks its SHA-256, and installs it to `%LOCALAPPDATA%\AfterEffectsMCP` or
`~/Library/Application Support/AfterEffectsMCP`. It then installs the bridge script and adds the server to the
[MCP clients it finds](CLIENTS.md).

On Windows, the installer also installs Node.js, pnpm and Python if they are missing, with winget and npm. On macOS, it installs Node.js with Homebrew, and pnpm.

## From source

```powershell
git clone https://github.com/axcel-blade/After-Effects-MCP.git
cd After-Effects-MCP
powershell -ExecutionPolicy Bypass -File scripts\install.ps1
```

On macOS, run `./scripts/install.sh` instead. The script installs dependencies, builds the server, installs the bridge script and prints the
config to add to your [MCP client](CLIENTS.md).

## Set up After Effects

The installers copy the bridge script to `Scripts/Startup` in After Effects' settings folder, for every version that has been started once.
On Windows that is `%APPDATA%\Adobe\After Effects\<version>`, on macOS `~/Library/Preferences/Adobe/After Effects/<version>`.

The script needs After Effects' setting **Allow Scripts to Write Files and Access Network** to answer the server. It applies to every script
you run in After Effects, so run only scripts you trust. Turn it on in one of these ways, then restart After Effects:

- **During the install:** quit After Effects and answer `y` when the installer asks.
- **With a command:** quit After Effects and run `pnpm install-bridge --allow-file-access` in the project folder, or
  `node dist/index.js install-bridge --allow-file-access` in the install folder. It keeps a backup of the preferences file, ending in
  `.after-effects-mcp.bak`, and changes nothing while After Effects is open.
- **By hand:** leave the Home screen with **New project**, because Preferences is disabled there. Open
  **Edit > Preferences > Scripting & Expressions** (macOS: **After Effects > Settings**), tick the setting and click **OK**.

After you install a new After Effects version, start it once and run `pnpm install-bridge` (or the installer) again.

## Check it

Restart your MCP client and ask: *"Check the After Effects status."* It should name your After Effects version and project.
If not, run `scripts\diagnostics.ps1` (macOS: `./scripts/diagnostics.sh`) and see [TROUBLESHOOTING.md](TROUBLESHOOTING.md).

## Uninstall

Quit your AI clients first. The installer also removes what it installed.

Windows (PowerShell):

```powershell
& ([scriptblock]::Create((irm https://axcel-blade.github.io/After-Effects-MCP/install.ps1))) -Uninstall
```

macOS (Terminal):

```bash
curl -fsSL https://axcel-blade.github.io/After-Effects-MCP/install.sh | bash -s -- --uninstall
```

This removes the install folder, its `after-effects` entries in your MCP clients, and its script in After Effects. Client entries that start another copy of the server
stay, and so do your documents, files in the install folder's `output`, Node.js and pnpm. For a custom folder, add
`-InstallDir` (macOS: `--dir`).

If nothing else needs it, turn off **Allow Scripts to Write Files and Access Network** in After Effects.

If you installed from source, remove the `after-effects` entry from your clients and what the server put in After Effects, then delete the project folder.
