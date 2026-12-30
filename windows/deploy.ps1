#Requires -RunAsAdministrator
# Builds the app and runs it as a Windows service. Safe to run again, such as after "git pull".

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue' # The progress bar makes downloads very slow.

$service = 'family-ledger'
$localService = '*S-1-5-19' # The LocalService account, whatever the language of Windows.
$winswUrl = 'https://github.com/winsw/winsw/releases/download/v2.15.0/WinSW.NET462.exe'
$winswHash = 'ebe20e08107b2bb0b27125d22aee432018b1a55f33fb2f4d9acc678328d0515b'

$root = Split-Path $PSScriptRoot
$winsw = Join-Path $PSScriptRoot 'family-ledger.exe'
$logs = Join-Path $PSScriptRoot 'logs'

# PowerShell doesn't stop by itself when a program fails.
function Invoke-Program {
  # [array] matters: a single argument would otherwise be a string, which @rest splits into characters.
  $program, [array]$rest = $args
  & $program @rest
  if ($LASTEXITCODE -ne 0) { throw "$program failed with exit code $LASTEXITCODE" }
}

# Check everything before touching a running service.
if ($root -like '\\*' -or $root -like "$env:SystemDrive\Users\*") {
  throw "The service account can't read $root. Put the app in a folder such as C:\FamilyLedger."
}
$node = Join-Path $env:ProgramFiles 'nodejs\node.exe'
if (-not (Test-Path -LiteralPath $node)) { throw "Node is not installed for all users: $node is missing." }
$nodeVersion = [version](& $node -p 'process.versions.node')
if ($nodeVersion -lt [version]'22.18') { throw "Node 22.18 or newer is needed. Found $nodeVersion." }
if (-not (Get-Command pnpm.cmd -ErrorAction SilentlyContinue)) {
  throw 'pnpm is missing. Install it with: npm.cmd install -g pnpm'
}

# Same rules as src/server/config.ts.
$database = $null
$config = Join-Path $root 'config.json'
if (Test-Path -LiteralPath $config) {
  $database = (Get-Content -LiteralPath $config -Raw -Encoding UTF8 | ConvertFrom-Json).database
}
if ($database) {
  $dataFolder = [IO.Path]::GetDirectoryName($database)
  if (-not (Test-Path -LiteralPath $dataFolder -PathType Container)) {
    throw "The database folder doesn't exist: $dataFolder"
  }
} else {
  $dataFolder = Join-Path $root 'data'
  New-Item -ItemType Directory -Force $dataFolder | Out-Null
}

if (-not (Test-Path -LiteralPath $winsw)) {
  Write-Host 'Downloading WinSW...'
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  Invoke-WebRequest $winswUrl -OutFile $winsw -UseBasicParsing
}
if ((Get-FileHash -LiteralPath $winsw -Algorithm SHA256).Hash -ne $winswHash) {
  throw "$winsw is not the expected WinSW version. Delete it and run this script again."
}

# A running service locks files that "pnpm install" may replace.
$installed = Get-Service $service -ErrorAction SilentlyContinue
if ($installed) {
  Write-Host 'Stopping the service...'
  Stop-Service $service
}

Push-Location $root
try {
  Invoke-Program pnpm.cmd install --frozen-lockfile
  Invoke-Program pnpm.cmd exec vite build
} finally {
  Pop-Location
}

New-Item -ItemType Directory -Force $logs | Out-Null
foreach ($folder in $dataFolder, $logs) {
  Invoke-Program icacls.exe $folder /grant "${localService}:(OI)(CI)M" /Q
}

if (-not $installed) { Invoke-Program $winsw install }
Start-Service $service

# The service counts as started even when the app inside it fails, so ask the app.
$port = ([xml](Get-Content -LiteralPath (Join-Path $PSScriptRoot 'family-ledger.xml') -Raw)).service.env.value
foreach ($attempt in 1..15) {
  Start-Sleep -Seconds 1
  try {
    Invoke-WebRequest "http://127.0.0.1:$port" -UseBasicParsing -TimeoutSec 5 | Out-Null
    Write-Host "Family Ledger is running at http://localhost:$port"
    Write-Host "Database folder: $dataFolder"
    exit 0
  } catch { }
}
throw "The app doesn't respond on port $port. See the log files in $logs"
