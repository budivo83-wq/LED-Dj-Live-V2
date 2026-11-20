param([switch]$BackendQuit)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$probe = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
$probe.Start()
$port = $probe.LocalEndpoint.Port
$probe.Stop()
$healthUrl = "http://127.0.0.1:$port/api/health"
$oldPort = $env:PORT
$caseDir = New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) ('led-launch-test-' + [guid]::NewGuid()))
Copy-Item -LiteralPath (Join-Path $root '.launch_leddj.ps1') -Destination $caseDir.FullName
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'fixtures/launcher-smoke.cjs') -Destination (Join-Path $caseDir.FullName 'server.js')
$entry = Join-Path $caseDir.FullName '.launch_leddj.ps1'
$log = Join-Path $caseDir.FullName 'launcher.log'
function Invoke-Launcher {
  Start-Process powershell.exe -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$entry`"" -WindowStyle Hidden -PassThru
}
try {
  $env:PORT = $port
  foreach ($cycle in 1,2) {
    $launcher = Invoke-Launcher
    $deadline = [DateTime]::UtcNow.AddSeconds(45)
    do {
      Start-Sleep -Milliseconds 200
      $rows = @(Select-String -LiteralPath $log -Pattern 'Edge started with PID (\d+)' -ErrorAction SilentlyContinue)
    } until ($rows.Count -ge $cycle -or $launcher.HasExited -or [DateTime]::UtcNow -gt $deadline)
    if ($rows.Count -ne $cycle) { throw "Window failed to start. Inspect $log" }
    $edge = Get-Process -Id ([int]$rows[-1].Matches[0].Groups[1].Value)
    $health = Invoke-RestMethod $healthUrl
    $backend = Get-Process -Id $health.pid
    $duplicate = Invoke-Launcher
    if (-not $duplicate.WaitForExit(5000) -or $duplicate.ExitCode -ne 0) { throw 'Duplicate launcher failed to return' }
    if ((Invoke-RestMethod $healthUrl).pid -ne $backend.Id) { throw 'Backend changed after duplicate launch' }
    if ($BackendQuit) {
      Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:$port/test-quit" | Out-Null
    } else {
      $deadline = [DateTime]::UtcNow.AddSeconds(12)
      do {
        $edge.Refresh()
        $closed = $edge.MainWindowHandle -and $edge.CloseMainWindow()
        if (-not $closed) { Start-Sleep -Milliseconds 200 }
      } until ($closed -or [DateTime]::UtcNow -gt $deadline)
      if (-not $closed) { throw 'Could not close the test window' }
    }
    if (-not $launcher.WaitForExit(12000) -or -not $backend.HasExited -or -not $edge.HasExited) { throw 'Launcher did not release both children' }
    Write-Output "Cycle $cycle passed"
  }
} finally {
  $env:PORT = $oldPort
  # Stop only the test launcher and its descendants if a check timed out.
  if ($launcher -and -not $launcher.HasExited) { taskkill.exe /PID $launcher.Id /T /F }
  Write-Output "Test logs and isolated Edge profile: $caseDir"
}
