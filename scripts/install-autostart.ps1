$ErrorActionPreference = 'Stop'

$repo = (Resolve-Path "$PSScriptRoot\..").Path

if (-not (Test-Path (Join-Path $repo 'web\dist'))) {
  Write-Error 'Run "npm run build" first'
  exit 1
}

New-Item -ItemType Directory -Force (Join-Path $repo 'logs') | Out-Null

$name = 'macro-and-cheese'
if (Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue) {
  Unregister-ScheduledTask -TaskName $name -Confirm:$false
}

# Launched through start-hidden.vbs rather than cmd.exe directly. A cmd.exe action is handed
# a console, which Windows Terminal adopts as a tab in whatever window is already open;
# closing that tab sends Ctrl+C and kills the server, which happened three times over two
# weeks. The shim starts the same command with a hidden window, so no tab ever appears.
# (S4U -- "run whether the user is logged on or not" -- would avoid a console entirely, but
# registering it is denied without administrator rights, and this install stays non-elevated.)
$action = New-ScheduledTaskAction -Execute 'wscript.exe' `
  -Argument "`"$repo\scripts\start-hidden.vbs`"" -WorkingDirectory $repo

# Two triggers. At logon for the usual case, and a repeating one that is the actual crash
# recovery: with MultipleInstances IgnoreNew a tick does nothing while the server is up, and
# starts it again once it is not. RestartCount was tried first and never fired -- Task
# Scheduler applies it when a task fails to *start*, not when a long-running one exits.
$triggers = @(
  (New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"),
  (New-ScheduledTaskTrigger -Once -At (Get-Date).Date `
    -RepetitionInterval (New-TimeSpan -Minutes 5))
)

# Interactive, because S4U registration is denied without administrator rights on this
# machine. That means the server still runs only while you are logged on -- the hidden
# window, not the logon type, is what keeps it alive. No administrator rights are needed or
# wanted: this serves personal data on a private network.
$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" `
  -LogonType Interactive -RunLevel Limited

# ExecutionTimeLimit Zero matters: the default kills long-running tasks after three days,
# which would look exactly like a random outage.
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) `
  -MultipleInstances IgnoreNew -StartWhenAvailable

Register-ScheduledTask -TaskName $name -Action $action -Trigger $triggers `
  -Principal $principal -Settings $settings | Out-Null

Write-Host "Registered scheduled task '$name'."
Write-Host "Runs at logon, hidden, and re-checks every 5 minutes so a crash recovers."
Write-Host "Log file: $repo\logs\server.log"
Write-Host "App: http://localhost:5175"
