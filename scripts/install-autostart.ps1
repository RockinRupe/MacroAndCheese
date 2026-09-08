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

# Routed through cmd.exe because npm is a .cmd shim on Windows and Task Scheduler will not
# execute it directly. Appending (>>) rather than overwriting so a crash loop leaves a
# readable history.
$action = New-ScheduledTaskAction -Execute 'cmd.exe' `
  -Argument '/c npm start >> logs\server.log 2>&1' -WorkingDirectory $repo

$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME

# No administrator rights are needed or wanted -- this serves personal data on a private
# network, and the script must run and succeed from a normal, non-elevated PowerShell.
$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" `
  -LogonType Interactive -RunLevel Limited

# ExecutionTimeLimit Zero matters: the default kills long-running tasks after three days,
# which would look exactly like a random outage. Hidden keeps a console window from
# appearing at logon.
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries -RestartCount 3 `
  -RestartInterval (New-TimeSpan -Minutes 1) `
  -ExecutionTimeLimit ([TimeSpan]::Zero) -Hidden

Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger `
  -Principal $principal -Settings $settings | Out-Null

Write-Host "Registered scheduled task '$name'."
Write-Host "Log file: $repo\logs\server.log"
Write-Host "App: http://localhost:5175"
