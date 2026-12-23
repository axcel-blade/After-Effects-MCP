<# Checks the runtime, After Effects, the bridge script, the connection and the Claude Desktop config. #>
. "$PSScriptRoot\common.ps1"
$ErrorActionPreference = 'Continue'

Write-Step 'Runtime'
Test-Node | Out-Null; Test-Pnpm | Out-Null
Write-Ok "Windows $([Environment]::OSVersion.Version), PowerShell $($PSVersionTable.PSVersion)"
if (Test-Path (Join-Path $ProjectRoot 'dist\index.js')) { Write-Ok 'Server built' } else { Write-Fail 'Server not built. Run: pnpm build' }

Write-Step 'After Effects'
$exes = @(Get-ChildItem (Join-Path $env:ProgramFiles 'Adobe\Adobe After Effects*\Support Files\AfterFX.exe') -ErrorAction SilentlyContinue)
if ($exes) { $exes | ForEach-Object { Write-Ok "Installed, version $($_.VersionInfo.ProductVersion) (22.0 or later is needed)" } }
else { Write-Warn2 "Not found in $(Join-Path $env:ProgramFiles 'Adobe')" }
if (Get-Process AfterFX -ErrorAction SilentlyContinue) { Write-Ok 'Running' } else { Write-Warn2 'Not running' }

Write-Step 'Bridge script'
$settings = Join-Path $env:APPDATA 'Adobe\After Effects'
$scripts = @(Get-ChildItem (Join-Path $settings '*\Scripts\Startup\after-effects-mcp.jsx') -ErrorAction SilentlyContinue)
if ($scripts) { $scripts | ForEach-Object { Write-Ok $_.FullName } } else { Write-Fail 'Not installed. Run: pnpm install-bridge' }
# After Effects saves this setting when it closes.
foreach ($prefs in @(Get-ChildItem (Join-Path $settings '*\Adobe After Effects * Prefs.txt') -ErrorAction SilentlyContinue)) {
  if (Select-String -LiteralPath $prefs.FullName -Pattern '"Pref_SCRIPTING_FILE_NETWORK_SECURITY" = "1"' -Quiet) { Write-Ok "Scripts may write files ($($prefs.Directory.Name))" }
  else { Write-Warn2 "Scripts could not write files when After Effects $($prefs.Directory.Name) was last closed. Turn on Preferences > Scripting & Expressions > Allow Scripts to Write Files and Access Network." }
}
$status = Join-Path $env:USERPROFILE '.after-effects-mcp\bridge\status.json'
if (Test-Path $status) {
  $state = Get-Content $status -Raw | ConvertFrom-Json
  $age = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds() - $state.time
  if ($state.busy) { Write-Warn2 "After Effects is $($state.busy)" }
  elseif ($age -lt 15) { Write-Ok 'Connected' }
  else { Write-Fail "No sign of the script for $([int]$age) seconds. Start After Effects and close any dialog in it." }
} else { Write-Fail 'The script has never run. Install it, turn on the setting above and restart After Effects.' }

Write-Step 'Claude Desktop config'
$config = Join-Path $env:APPDATA 'Claude\claude_desktop_config.json'
if (Test-Path $config) {
  $entry = (Get-Content $config -Raw | ConvertFrom-Json).mcpServers.'after-effects'
  if ($entry) { Write-Ok "Server added: $($entry.args -join ' ')" } else { Write-Warn2 'No "after-effects" server in claude_desktop_config.json' }
} else { Write-Warn2 "$config not found" }
