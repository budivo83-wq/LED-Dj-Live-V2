$ErrorActionPreference = 'Stop'
$project = $PSScriptRoot
$port = if ($env:PORT) { [int]$env:PORT } else { 3000 }
if ($port -lt 1 -or $port -gt 65535) { throw 'PORT must be between 1 and 65535.' }
$url = "http://localhost:$port"
$healthUrl = "http://127.0.0.1:$port/api/health"
$logPath = Join-Path $project 'launcher.log'
$script:cleanedUp = $false
$script:node = $null
$script:edgeProc = $null

Add-Type -AssemblyName System.Windows.Forms

function Write-LauncherLog([string]$message) {
  $stamp = Get-Date -Format 'yyyy-MM-dd HH:mm:ss.fff'
  Add-Content -LiteralPath $logPath -Value ("[$stamp] $message")
}

function Stop-OwnedProcessTree($process) {
  if ($process -and -not $process.HasExited) {
    & taskkill.exe /PID $process.Id /T /F *> $null
  }
}

function Cleanup {
  if ($script:cleanedUp) { return }
  $script:cleanedUp = $true
  try { Stop-OwnedProcessTree $script:edgeProc }
  finally { Stop-OwnedProcessTree $script:node }
}

function Wait-ForHttpReady([string]$targetUrl, [int]$timeoutSec = 30) {
  $deadline = (Get-Date).AddSeconds($timeoutSec)
  while ((Get-Date) -lt $deadline) {
    if ($script:node.HasExited) { return $false }
    try {
      $response = Invoke-WebRequest -Uri $targetUrl -UseBasicParsing -TimeoutSec 2 -MaximumRedirection 0 -ErrorAction Stop
      if ($response.StatusCode -eq 200) { return $true }
    } catch {
      Start-Sleep -Milliseconds 250
    }
  }
  return $false
}

function Show-LauncherError([string]$message) {
  [System.Windows.Forms.MessageBox]::Show($message, 'LED Dj live launcher', 'OK', 'Error') | Out-Null
}

# A second launch on the same port signals the owner.
$created = $false
$workspaceMutex = ($project -replace '[^A-Za-z0-9]', '_')
$activateName = "Local\LedDjLive-$workspaceMutex-Port$port-Activate"
$activate = [Threading.EventWaitHandle]::new($false, 'AutoReset', $activateName, [ref]$created)
if (-not $created) {
  [void]$activate.Set()
  $activate.Dispose()
  return
}
try {
  Write-LauncherLog 'Starting backend node.exe server.js'
  $stdoutPath = Join-Path $project 'server.stdout.log'
  $stderrPath = Join-Path $project 'server.err.log'
  $script:node = Start-Process -FilePath 'node.exe' -ArgumentList 'server.js' -WorkingDirectory $project -WindowStyle Hidden -RedirectStandardOutput $stdoutPath -RedirectStandardError $stderrPath -PassThru
  Write-LauncherLog ('node.exe started with PID ' + $script:node.Id)
  if (-not (Wait-ForHttpReady $healthUrl 30)) {
    $exitCode = if ($script:node.HasExited) { $script:node.ExitCode } else { 'running' }
    throw ('Server did not become ready on ' + $healthUrl + ' (node=' + $exitCode + ')')
  }
  $listener = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction Stop
  if ($script:node.HasExited -or $script:node.Id -notin $listener.OwningProcess) {
    throw "Port $port is already used by another server."
  }
  Write-LauncherLog "Server ready on $url"

  $edgePaths = @(
    ($env:ProgramFiles + '\Microsoft\Edge\Application\msedge.exe')
    (${env:ProgramFiles(x86)} + '\Microsoft\Edge\Application\msedge.exe')
  )
  $edge = $edgePaths | Where-Object { Test-Path $_ } | Select-Object -First 1
  if (-not $edge) { $edge = 'msedge.exe' }

  $screen = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
  $height = $screen.Height
  $width = [Math]::Floor($screen.Width * 0.82)
  $x = [Math]::Floor(($screen.Width - $width) / 2)
  $y = 0

  $profileName = if ($port -eq 3000) { '.edge-app-profile' } else { ".edge-app-profile-$port" }
  $profile = Join-Path $project $profileName
  $edgeArgs = @(
    "--app=$url"
    "--user-data-dir=`"$profile`""
    "--window-size=$width,$height"
    "--window-position=$x,$y"
    '--disable-infobars',
    '--disable-session-crashed-bubble',
    '--no-first-run',
    '--disable-pinch',
    '--overscroll-history-navigation=0'
  )

  $script:edgeProc = Start-Process -FilePath $edge -ArgumentList $edgeArgs -PassThru
  Write-LauncherLog ('Edge started with PID ' + $script:edgeProc.Id)
  while ($script:edgeProc -and -not $script:edgeProc.HasExited) {
    if ($script:node.HasExited) { break }
    if ($activate.WaitOne(250)) {
      try {
        (New-Object -ComObject WScript.Shell).AppActivate($script:edgeProc.Id) | Out-Null
      } catch {
        Write-Warning "Could not focus the existing window: $_"
      }
    }
  }
} catch {
  $err = $_.Exception.Message
  Write-LauncherLog ('ERROR: ' + $err)
  Show-LauncherError ($err + [Environment]::NewLine + 'Zkontroluj launcher.log a server.err.log ve slozce projektu.')
} finally {
  try { Cleanup } finally { $activate.Dispose() }
}
