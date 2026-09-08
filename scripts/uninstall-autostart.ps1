$name = 'macro-and-cheese'
if (Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue) {
  Unregister-ScheduledTask -TaskName $name -Confirm:$false
  Write-Host "Removed scheduled task '$name'."
} else {
  Write-Host "No scheduled task named '$name' — nothing to remove."
}
