<#
.SYNOPSIS
  Installs dependencies, builds the server, installs the bridge script and prints the MCP client configuration.
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\install.ps1
#>
param([switch]$NoBridge)
. "$PSScriptRoot\common.ps1"

Write-Step 'Checking prerequisites'
if (-not (Test-Node)) { exit 1 }
if (-not (Test-Pnpm)) { exit 1 }

Write-Step 'Installing dependencies'
Invoke-Pnpm @('install', '--frozen-lockfile')
Write-Step 'Building'
Invoke-Pnpm @('build')
if (-not $NoBridge) {
  Write-Step 'Installing the bridge script'
  Invoke-Pnpm @('install-bridge')
}

Write-Step 'Add this to your MCP client config, such as %APPDATA%\Claude\claude_desktop_config.json:'
$entry = Join-Path $ProjectRoot 'dist\index.js'
Write-Host (@{ mcpServers = @{ 'after-effects' = @{ command = 'node'; args = @($entry) } } } | ConvertTo-Json -Depth 6)
Write-Step 'In After Effects, turn on Preferences > Scripting & Expressions > Allow Scripts to Write Files and Access Network, and restart it. Then run scripts\diagnostics.ps1 to check the connection.'
