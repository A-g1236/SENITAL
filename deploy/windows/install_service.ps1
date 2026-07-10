# install_service.ps1
# Requires Run as Administrator

$ServicePath = "C:\Program Files\Sentinel\sentinel-agent.exe"
$ServiceName = "SentinelAgent"
$ServiceDisplayName = "Sentinel Endpoint Security Agent"
$ServiceDescription = "Provides unified endpoint management and continuous monitoring."

# Ensure running as Administrator
if (-Not ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole] 'Administrator')) {
    Write-Warning "Please run this script as an Administrator."
    Break
}

# Register the Windows Service
Write-Host "Registering $ServiceName..."
New-Service -Name $ServiceName `
            -BinaryPathName $ServicePath `
            -DisplayName $ServiceDisplayName `
            -Description $ServiceDescription `
            -StartupType Automatic

# Configure service to restart on failure
sc.exe failure $ServiceName reset= 0 actions= restart/60000/restart/60000/restart/60000

Write-Host "Starting $ServiceName..."
Start-Service -Name $ServiceName

Write-Host "Sentinel Agent has been installed and started."
