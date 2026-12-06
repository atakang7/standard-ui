# Registers Standard UI as a scheduled task running as the interactive user
# at logon, hidden (no console window). Because it runs in the user session,
# folder dialogs and user config keys work directly.
$ErrorActionPreference = "Stop"
$taskName = "Standard UI"
$vbsLauncher = Join-Path $PSScriptRoot "start-standard-ui.vbs"
$wscript = (Get-Command wscript.exe -ErrorAction Stop).Source
# wscript hosts the .vbs with no console at all, so the PowerShell start
# script and its npm/node child never get a visible shell window.
$arguments = """$vbsLauncher"""

$action = New-ScheduledTaskAction -Execute $wscript -Argument $arguments
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$principal = New-ScheduledTaskPrincipal -UserId ("{0}\{1}" -f $env:COMPUTERNAME, $env:USERNAME) -LogonType Interactive
$settings = New-ScheduledTaskSettingsSet `
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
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
