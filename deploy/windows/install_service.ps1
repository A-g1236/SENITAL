param(
    [Parameter(Mandatory=$true)][string]$ServerUrl,
    [Parameter(Mandatory=$true)][string]$ApiKey,
    [ValidateSet("ScheduledTask", "Service")][string]$Mode = "ScheduledTask",
    [string]$AgentRoot = (Join-Path $PSScriptRoot "..\..\agent"),
    [string]$TaskName = "Sentinel Endpoint Agent",
    [string]$ServiceName = "SentinelAgent"
)
$ErrorActionPreference = "Stop"
if ($ApiKey -eq "sk_sentinel_demo") { throw "A real enrollment key is required; demo keys are not accepted." }
$AgentRoot = (Resolve-Path $AgentRoot).Path
$Installer = Join-Path $AgentRoot "install.ps1"
if (-not (Test-Path $Installer)) { throw "Agent installer not found: $Installer" }
& $Installer -ServerUrl $ServerUrl -ApiKey $ApiKey
$Python = Join-Path $AgentRoot ".venv\Scripts\python.exe"

if ($Mode -eq "ScheduledTask") {
    $Action = New-ScheduledTaskAction -Execute $Python -Argument "-m sentinel_agent.agent" -WorkingDirectory $AgentRoot
    $Trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
    $Principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited
    Register-ScheduledTask -TaskName $TaskName -Action $Action -Trigger $Trigger -Principal $Principal -Description "Sentinel endpoint agent" -Force | Out-Null
    Start-ScheduledTask -TaskName $TaskName
    Write-Host "Installed and started scheduled task '$TaskName'. User-mode monitoring is active; privileged host/firewall features may be degraded."
    return
}

# The Python agent is not itself a Windows SCM service executable. NSSM provides
# the service wrapper; require an installed wrapper instead of registering a
# process that Windows would immediately consider failed.
$Nssm = Get-Command nssm.exe -ErrorAction SilentlyContinue
if (-not $Nssm) { throw "Service mode requires NSSM on PATH. Install NSSM or use -Mode ScheduledTask." }
if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw "Service mode requires an elevated PowerShell session."
}
& $Nssm.Source install $ServiceName $Python "-m sentinel_agent.agent"
& $Nssm.Source set $ServiceName AppDirectory $AgentRoot
& $Nssm.Source set $ServiceName DisplayName "Sentinel Endpoint Security Agent"
& $Nssm.Source set $ServiceName Start SERVICE_AUTO_START
& $Nssm.Source set $ServiceName AppEnvironmentExtra "SENTINEL_SERVER_URL=$ServerUrl" "SENTINEL_API_KEY=$ApiKey"
& $Nssm.Source start $ServiceName
if ($LASTEXITCODE -ne 0) { throw "NSSM service setup failed with exit code $LASTEXITCODE" }
Write-Host "Installed and started service '$ServiceName'."
