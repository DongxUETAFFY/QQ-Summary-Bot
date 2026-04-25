$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$workerDir = Split-Path -Parent $scriptDir
$repoRoot = Split-Path -Parent $workerDir
$tokenTxtPath = Join-Path $repoRoot "deploy\cloudflare-api-token.txt"
$tokenMdPath = Join-Path $repoRoot "deploy\cloudflare-api-token.md"

function Get-TokenFromFile {
  param(
    [string]$Path
  )

  if (-not (Test-Path $Path)) {
    return ""
  }

  $raw = Get-Content $Path -Raw
  $match = [regex]::Match($raw, 'cf[a-z0-9_:-]+', 'IgnoreCase')
  if ($match.Success) {
    return $match.Value.Trim()
  }

  return $raw.Trim()
}

$token = $env:CLOUDFLARE_API_TOKEN
if (-not $token) {
  $token = $env:CF_API_TOKEN
}
if (-not $token) {
  $token = Get-TokenFromFile -Path $tokenTxtPath
}
if (-not $token) {
  $token = Get-TokenFromFile -Path $tokenMdPath
}

if (-not $token) {
  Write-Error "Missing Cloudflare API token. Set CLOUDFLARE_API_TOKEN or create deploy/cloudflare-api-token.txt / .md."
}

$env:CLOUDFLARE_API_TOKEN = $token

Push-Location $workerDir
try {
  & npx wrangler @args
  exit $LASTEXITCODE
} finally {
  Pop-Location
}
