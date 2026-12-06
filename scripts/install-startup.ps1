# Registers Standard UI as a scheduled task that runs as the interactive user
# at logon. Runs hidden (no console window) and starts automatically when you
# log in. Because it runs in your session, user-folder dialogs and your
# config keys work directly.
$ErrorActionPreference = "Stop"
$taskName = "Standard UI"
$startScript = Join-Path $PSScriptRoot "start-standard-ui.ps1"
$powerShell = (Get-Command powershell.exe -ErrorAction Stop).Source
$arguments = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$startScript`""

$action = New-ScheduledTaskAction -Execute $powerShell -Argument $arguments
$trigger = New-ScheduledTaskTrigger -AtLogOn
$principal = New-ScheduledTaskPrincipal -UserId "$env:COMPUTERNAME\$env:USERNAME" -LogonType Interactive
$settings = New-ScheduledTaskSettingsSet `
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
  -RestartCount 3 `
  -RestartInterval (New-TimeSpan -Minutes 1) `
  -ExecutionTimeLimit ([TimeSpan]::Zero) `
  -StartWhenAvailable

Register-ScheduledTask `
  -TaskName $taskName `
  -Action $action `
  -Trigger $trigger `
  -Principal $principal `
  -Settings $settings `
  -Description "Standard UI: starts at logon, hidden, runs in your session." `
  -Force | Out-Null

Write-Host "Installed user service task: $taskName (logon, hidden, in your session)"
