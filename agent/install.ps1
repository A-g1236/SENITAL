param(
    [string]$ServerUrl = $env:SENTINEL_SERVER_URL,
    [string]$ApiKey = $env:SENTINEL_API_KEY,
    [switch]$InstallScheduledTask
)
$ErrorActionPreference = "Stop"

if (-not $ServerUrl) { throw "Pass -ServerUrl or set SENTINEL_SERVER_URL." }
if (-not $ApiKey -or $ApiKey -eq "sk_sentinel_demo") { throw "Pass a real enrollment key with -ApiKey or SENTINEL_API_KEY; demo keys are not accepted." }

$AgentRoot = $PSScriptRoot
$PythonCommand = Get-Command python -ErrorAction SilentlyContinue
if (-not $PythonCommand) { $PythonCommand = Get-Command py -ErrorAction Stop }
$Python = $PythonCommand.Source
$VenvPython = Join-Path $AgentRoot ".venv\Scripts\python.exe"
if (-not (Test-Path $VenvPython)) {
    if ($PythonCommand.Name -eq "py.exe") { & $Python -3 -m venv (Join-Path $AgentRoot ".venv") }
    else { & $Python -m venv (Join-Path $AgentRoot ".venv") }
}
& $VenvPython -m pip install --upgrade pip
& $VenvPython -m pip install -e $AgentRoot

$ConfigDir = Join-Path $env:USERPROFILE ".sentinel"
New-Item -ItemType Directory -Force -Path $ConfigDir | Out-Null
$Config = @{ server_url = $ServerUrl; api_key = $ApiKey; poll_interval_ms = 500; enable_clipboard = $true; enable_network = $true; log_level = "INFO" }
$ConfigJson = $Config | ConvertTo-Json
[System.IO.File]::WriteAllText((Join-Path $ConfigDir "config.json"), $ConfigJson, [System.Text.UTF8Encoding]::new($false))

if ($InstallScheduledTask) {
    $Action = New-ScheduledTaskAction -Execute $VenvPython -Argument "-m sentinel_agent.agent" -WorkingDirectory $AgentRoot
    $Trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
    $Principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited
    Register-ScheduledTask -TaskName "Sentinel Endpoint Agent" -Action $Action -Trigger $Trigger -Principal $Principal -Description "Sentinel user-session endpoint monitoring" -Force | Out-Null
    Start-ScheduledTask -TaskName "Sentinel Endpoint Agent"
    Write-Host "Scheduled task installed. Hosts-file and firewall enforcement require an elevated deployment."
} else {
    Write-Host "Installed. Run: $VenvPython -m sentinel_agent.agent"
}
Write-Host "Configuration saved to $ConfigDir\config.json"
