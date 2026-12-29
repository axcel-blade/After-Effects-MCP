# Configuration

## Settings

Both are optional. Set them in your MCP client's `env` block, or in a `.env` file in the project folder (see `.env.example`).
The client's values win.

| Variable | Default | Purpose |
|---|---|---|
| `AFTER_EFFECTS_MCP_ALLOWED_PATHS` | no limit | Folders that opening, saving, importing and rendering may use, separated by `;` on Windows and `:` on macOS |
| `AFTER_EFFECTS_MCP_TIMEOUT_MS` | `60000` | How long to wait for After Effects to answer a call |

To add the server to a client, see [CLIENTS.md](CLIENTS.md).

## Installer options

| Windows | macOS | Environment variable | Effect |
|---|---|---|---|
| `-Version 1.0.0` | `--version 1.0.0` | `AFTER_EFFECTS_MCP_VERSION` | Install that version |
| `-InstallDir D:\Tools` | `--dir ~/tools` | `AFTER_EFFECTS_MCP_DIR` | Install folder |
| `-Archive file.zip` | `--archive file.zip` | | Install from a local release ZIP |
| `-NoClients` | `--no-clients` | `AFTER_EFFECTS_MCP_CONFIGURE_CLIENTS=0` | Leave MCP client configs alone |
| `-Uninstall` | `--uninstall` | `AFTER_EFFECTS_MCP_UNINSTALL=1` | Remove After Effects MCP ([details](INSTALLATION.md#uninstall)) |
| `-NoBridge` | `--no-bridge` | `AFTER_EFFECTS_MCP_INSTALL_BRIDGE=0` | Do not install the bridge script |
| `-AllowFileAccess` | `--allow-file-access` | `AFTER_EFFECTS_MCP_ALLOW_FILE_ACCESS=1` | Turn on After Effects' file access setting without asking. `0` leaves it as it is |

The install folder's contents are replaced on every run, except `.env`. Use a folder of its own.
