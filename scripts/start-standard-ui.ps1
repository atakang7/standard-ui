# Starts Standard UI (Next.js). Designed to run as the root (SYSTEM) scheduled
# task "Standard UI" at boot, so no terminal window ever appears.
#
# As SYSTEM the home dir is C:\WINDOWS\system32\config\systemprofile, so the
# user's credentials (~/.config/axon/.env, ~/.config/cortex/config.yaml) are not
# visible to the server or to Axon. We forward the user's identity and config
# into the environment instead of duplicating secrets:
#   USERPROFILE/HOME  -> C:\Users\<user>   (lets code find ~/.config/...)
#   OPENROUTER_API_KEY from ~/.config/axon/.env (consumed by standard-ui + Axon)
#   AXON_ENV -> same file, so standard-ui re-reads it if the key rotates
#   LLM_PROVIDER / LLM_MODEL -> Axon's model config from ~/.config/cortex/config.yaml

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot

$existing = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
if ($existing) { exit 0 }

# --- resolve the real user profile (whoever the machine belongs to) ----------
$userProfile = $env:USERPROFILE
if ($userProfile -and $userProfile -notlike "*systemprofile*") {
  # Already running as a normal user (dev) - keep the real environment.
} else {
  $userProfile = (Get-ChildItem "C:\Users" -Directory |
    Where-Object { $_.Name -notin @("Public", "Default", "Default User", "All Users") -and (Test-Path (Join-Path $_.FullName ".config\axon\.env")) } |
    Select-Object -First 1).FullName
  if (-not $userProfile) {
    $userProfile = (Get-ChildItem "C:\Users" -Directory |
      Where-Object { $_.Name -notin @("Public", "Default", "Default User", "All Users") -and (Test-Path (Join-Path $_.FullName "NTUSER.DAT")) } |
      Select-Object -First 1).FullName
  }
}
if (-not $userProfile) { throw "Could not locate the user profile directory." }

$axonEnvFile = Join-Path $userProfile ".config\axon\.env"

# --- environment for the server and the Axon child process -------------------
$env:USERPROFILE = $userProfile
$env:HOME        = $userProfile
$env:HOMEDRIVE   = "C:"
$env:HOMEPATH    = $userProfile.Substring(3)
$env:AXON_ENV    = $axonEnvFile

# Forward OpenRouter credentials from the user's Axon env file.
if (Test-Path $axonEnvFile) {
  Get-Content $axonEnvFile | ForEach-Object {
    if ($_ -match '^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$') {
      $name = $Matches[1]
      $value = $Matches[2].Trim().Trim('"').Trim("'")
      if ($name -in @("OPENROUTER_API_KEY", "OPENAI_API_KEY", "ANTHROPIC_API_KEY", "GITHUB_TOKEN")) {
        Set-Item -Path ("env:" + $name) -Value $value
      }
    }
  }
}

# Forward Axon's model choice (provider/model) from ~/.config/cortex/config.yaml.
$cortexConfig = Join-Path $userProfile ".config\cortex\config.yaml"
if (Test-Path $cortexConfig) {
  $provider = (Select-String -Path $cortexConfig -Pattern '^\s*provider:\s*(\S+)' | Select-Object -First 1).Matches[0].Groups[1].Value
  $model    = (Select-String -Path $cortexConfig -Pattern '^\s*model:\s*(\S+)'    | Select-Object -First 1).Matches[0].Groups[1].Value
  if ($provider) { $env:LLM_PROVIDER = $provider }
  if ($model)    { $env:LLM_MODEL    = $model }
}

Set-Location -LiteralPath $repoRoot
$npm = (Get-Command npm.cmd -ErrorAction Stop).Source
if (Test-Path (Join-Path $repoRoot ".next\BUILD_ID")) {
  & $npm run start
} else {
  & $npm run dev
}
