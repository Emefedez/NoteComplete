param(
  [Parameter(Mandatory = $true)][ValidateSet('Check', 'Enable', 'Import', 'Remove')][string]$Action,
  [string]$Distro = 'NoteComplete-EuroOffice',
  [string]$InstallDir = '',
  [string]$BaseTar = '',
  [string]$Layers = '',
  [string]$ApplyScript = ''
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)

function Say($obj) { $obj | ConvertTo-Json -Compress -Depth 4 | Write-Output }
function Wsl([string[]]$argv, [switch]$Utf8) {
  $prevEnc = [Console]::OutputEncoding
  [Console]::OutputEncoding = if ($Utf8) { [System.Text.UTF8Encoding]::new($false) } else { [System.Text.Encoding]::Unicode }
  try {
    $out = & wsl.exe @argv 2>&1 | Out-String
  } finally {
    [Console]::OutputEncoding = $prevEnc
  }
  return @{ code = $LASTEXITCODE; text = ($out -replace "`0", '').Trim() }
}
function WslPath([string]$p) {
  $r = Wsl -Utf8 @('-d', $Distro, '-u', 'root', '--', 'wslpath', '-a', ($p -replace '\\', '/'))
  if ($r.code -ne 0) { throw "wslpath failed: $($r.text)" }
  return $r.text
}

try {
  switch ($Action) {
    'Check' {
      $wsl = [bool](Get-Command wsl.exe -ErrorAction SilentlyContinue)
      if (-not $wsl) { Say @{ ok = $true; wsl = $false; version2 = $false; distro = $false; rebootNeeded = $false }; exit 0 }
      $status = Wsl @('--status')
      $version2 = ($status.code -eq 0)
      $list = Wsl @('--list', '--quiet')
      if (-not $version2) {
        # A registered WSL2 distribution also proves support when --status fails.
        $verbose = Wsl @('--list', '--verbose')
        $version2 = ($verbose.code -eq 0 -and $verbose.text -match '(?m)^.+\s+2\s*$')
      }
      $hasDistro = [bool](($list.code -eq 0) -and (($list.text -split "`r?`n") -contains $Distro))
      $reboot = $false
      if (-not $version2) {
        try {
          $vmp = Get-WindowsOptionalFeature -Online -FeatureName VirtualMachinePlatform -ErrorAction Stop
          $reboot = $vmp.RestartNeeded
        } catch { }
      }
      Say @{ ok = $true; wsl = $true; version2 = $version2; distro = $hasDistro; rebootNeeded = $reboot; status = $status.text }
    }
    'Enable' {
      $p = Start-Process -FilePath 'wsl.exe' -ArgumentList '--install', '--no-distribution' -Verb RunAs -Wait -PassThru
      Say @{ ok = ($p.ExitCode -eq 0 -or $p.ExitCode -eq 3010); code = $p.ExitCode; rebootNeeded = ($p.ExitCode -eq 3010 -or $p.ExitCode -eq 0) }
      if ($p.ExitCode -ne 0 -and $p.ExitCode -ne 3010) { exit 1 }
    }
    'Import' {
      if (-not $InstallDir -or -not $BaseTar -or -not $ApplyScript) { throw 'Import needs -InstallDir, -BaseTar and -ApplyScript.' }
      New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
      $list = Wsl @('--list', '--quiet')
      if (($list.text -split "`r?`n") -contains $Distro) { Wsl @('--unregister', $Distro) | Out-Null }
      $r = Wsl @('--import', $Distro, $InstallDir, $BaseTar, '--version', '2')
      if ($r.code -ne 0) { throw "wsl --import failed: $($r.text)" }
      $apply = WslPath $ApplyScript
      foreach ($layer in ($Layers -split ';' | Where-Object { $_ })) {
        $r = Wsl -Utf8 @('-d', $Distro, '-u', 'root', '--', 'sh', $apply, (WslPath $layer))
        if ($r.code -ne 0) { throw "Applying a layer failed: $($r.text)" }
      }
      Say @{ ok = $true; distro = $Distro }
    }
    'Remove' {
      $r = Wsl @('--terminate', $Distro)
      $r = Wsl @('--unregister', $Distro)
      Say @{ ok = ($r.code -eq 0); text = $r.text }
    }
  }
} catch {
  Say @{ ok = $false; error = $_.Exception.Message }
  exit 1
}
