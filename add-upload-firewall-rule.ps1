$ErrorActionPreference = "Stop"

$ruleName = "VOID Upload 8787"
$port = 8787

function Ensure-Admin {
  $id = [Security.Principal.WindowsIdentity]::GetCurrent()
  $p = New-Object Security.Principal.WindowsPrincipal($id)
  if (-not $p.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Write-Host "Requesting Administrator permission..."
    $args = @(
      "-NoProfile",
      "-ExecutionPolicy", "Bypass",
      "-File", "`"$PSCommandPath`""
    )
    Start-Process PowerShell -Verb RunAs -ArgumentList $args
    exit 0
  }
}

Ensure-Admin

try {
  $existing = Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue
  if ($null -ne $existing) {
    Write-Host "Firewall rule already exists:" $ruleName
    exit 0
  }

  New-NetFirewallRule `
    -DisplayName $ruleName `
    -Direction Inbound `
    -Action Allow `
    -Protocol TCP `
    -LocalPort $port `
    -Profile Any | Out-Null

  Write-Host "OK: Firewall rule added:" $ruleName
} catch {
  Write-Host "FAILED:" $_.Exception.Message
  exit 1
} finally {
  Write-Host ""
  Write-Host "You can close this window."
  Pause
}

