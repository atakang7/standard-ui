' Standard UI windowless launcher.
' wscript.exe creates no console at all, so the PowerShell start script
' (and the npm/node child it spawns) never gets a visible shell window.
' Registered as the "Standard UI" scheduled task action by
' register-user-task.ps1.
Set sh = CreateObject("WScript.Shell")
scriptDir = Left(WScript.ScriptFullName, InStrRev(WScript.ScriptFullName, "\"))
sh.CurrentDirectory = scriptDir
sh.Run "powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File """ & scriptDir & "start-standard-ui.ps1""", 0, False
