# Sentinel endpoint installer (Windows). Pass -AgentDir when the source is not
# present beside this script, or set SENTINEL_AGENT_DIR.
param(
    [string]$ServerUrl = $(if ($env:SENTINEL_SERVER_URL) { $env:SENTINEL_SERVER_URL } else { "http://127.0.0.1:8000" }),
    [string]$ApiKey = $env:SENTINEL_API_KEY,
    [string]$AgentDir = $env:SENTINEL_AGENT_DIR
)
$ErrorActionPreference = "Stop"
if (-not $ApiKey -or $ApiKey -eq "sk_sentinel_demo") { throw "SENTINEL_API_KEY is required and must be a real enrollment key." }

if (-not $AgentDir) { $AgentDir = Join-Path $PSScriptRoot "..\..\agent" }
if (-not (Test-Path (Join-Path $AgentDir "pyproject.toml"))) {
    throw "Agent source not found. Pass -AgentDir or set SENTINEL_AGENT_DIR to the agent directory."
}
$AgentDir = (Resolve-Path $AgentDir).Path
$VenvPython = Join-Path $AgentDir ".venv\Scripts\python.exe"
$Python = Get-Command python -ErrorAction SilentlyContinue
if (-not $Python) { $Python = Get-Command py -ErrorAction SilentlyContinue }
if (-not $Python) { throw "Python 3 is required to install the endpoint agent." }
if (-not (Test-Path $VenvPython)) {
    if ($Python.Name -eq "py.exe") { & $Python.Source -3 -m venv (Join-Path $AgentDir ".venv") }
    else { & $Python.Source -m venv (Join-Path $AgentDir ".venv") }
}
if (Test-Path (Join-Path $AgentDir "requirements.txt")) {
    & $VenvPython -m pip install -r (Join-Path $AgentDir "requirements.txt")
} else {
    & $VenvPython -m pip install -e $AgentDir
}
if ($LASTEXITCODE -ne 0) { throw "Python dependency installation failed ($LASTEXITCODE)." }

$ConfigDir = Join-Path $env:USERPROFILE ".sentinel"
New-Item -ItemType Directory -Force -Path $ConfigDir | Out-Null
$ConfigFile = Join-Path $ConfigDir "config.json"
$Config = @{ server_url = $ServerUrl; api_key = $ApiKey; poll_interval_ms = 500; enable_clipboard = $true; enable_network = $true; enable_process_monitor = $true; enable_usb_monitor = $true; log_level = "INFO" } | ConvertTo-Json
[System.IO.File]::WriteAllText($ConfigFile, $Config, [System.Text.UTF8Encoding]::new($false))

# Keep configuration readable only by the current user, SYSTEM, and local admins.
$UserSid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
& icacls.exe $ConfigDir /inheritance:r /grant:r "*$($UserSid):(OI)(CI)(F)" "*S-1-5-18:(OI)(CI)(F)" "*S-1-5-32-544:(OI)(CI)(F)" | Out-Null
if ($LASTEXITCODE -ne 0) { Write-Warning "Could not set the preferred configuration directory ACL; existing user-profile permissions remain in place." }
& icacls.exe $ConfigFile /inheritance:r /grant:r "*$($UserSid):(F)" "*S-1-5-18:(F)" "*S-1-5-32-544:(F)" | Out-Null
if ($LASTEXITCODE -ne 0) { Write-Warning "Could not set the preferred configuration file ACL; existing user-profile permissions remain in place." }

$DeployScript = Join-Path $AgentDir "..\deploy\windows\install_service.ps1"
if (Test-Path $DeployScript) {
    & $DeployScript -ServerUrl $ServerUrl -ApiKey $ApiKey -Mode ScheduledTask -AgentRoot $AgentDir
} else {
    $Action = New-ScheduledTaskAction -Execute $VenvPython -Argument "-m sentinel_agent.agent" -WorkingDirectory $AgentDir
    $Trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
    $Principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited
    Register-ScheduledTask -TaskName "Sentinel Endpoint Agent" -Action $Action -Trigger $Trigger -Principal $Principal -Description "Sentinel endpoint DLP and Shadow AI monitoring" -Force | Out-Null
    Start-ScheduledTask -TaskName "Sentinel Endpoint Agent"
}
Write-Host "Sentinel agent installed and started as a user logon task. Config: $ConfigFile"
