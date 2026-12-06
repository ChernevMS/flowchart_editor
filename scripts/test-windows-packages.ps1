$ErrorActionPreference = 'Stop'
$artifacts = Join-Path $PSScriptRoot '../build/artifacts'
$stage = Join-Path $env:RUNNER_TEMP ('flowchart-install-' + [Guid]::NewGuid())
New-Item -ItemType Directory -Path $stage | Out-Null
function Invoke-Installer($exe, $arguments) {
    $process = Start-Process -FilePath $exe -ArgumentList $arguments -Wait -PassThru
    if ($process.ExitCode -notin @(0,3010)) { throw "Installer returned $($process.ExitCode)" }
}
function Test-Window($folder) {
    $exe = Get-ChildItem -Path $folder -Recurse -Filter 'flowchart-editor.exe' | Select-Object -First 1
    if (!$exe) { throw "Missing installed program in $folder" }
    $process = Start-Process -FilePath $exe.FullName -PassThru
    try {
        for ($i=0; $i -lt 100; $i++) {
            Start-Sleep -Milliseconds 250
            $process.Refresh()
            if ($process.HasExited) { throw 'Installed editor exited during startup' }
            if ($process.MainWindowTitle -eq 'Flowchart Editor') { return }
        }
        throw 'Installed editor did not open its main window'
    } finally {
        if (!$process.HasExited) {
            [void]$process.CloseMainWindow()
            if (!$process.WaitForExit(5000)) { $process.Kill() }
        }
    }
}
$msiFiles = @(Get-ChildItem $artifacts -Filter '*.msi')
if ($msiFiles.Count -ne 2) { throw 'Expected English and Russian MSI packages' }
$nsis = (Get-ChildItem $artifacts -Filter '*.exe' | Select-Object -First 1).FullName
$msiRoot = Join-Path $stage 'msi'
foreach ($package in $msiFiles) {
    $msi = $package.FullName
    Invoke-Installer 'msiexec.exe' "/i `"$msi`" /qn /norestart INSTALLDIR=`"$msiRoot`""
    try { Test-Window $msiRoot } finally { Invoke-Installer 'msiexec.exe' "/x `"$msi`" /qn /norestart" }
    Write-Output "Verified $($package.Name)"
}
$nsisRoot = Join-Path $stage 'nsis'
Invoke-Installer $nsis "/S /D=$nsisRoot"
try { Test-Window $nsisRoot } finally {
    $uninstall = (Get-ChildItem $nsisRoot -Filter 'uninstall*.exe' | Select-Object -First 1).FullName
    Invoke-Installer $uninstall '/S'
}
Write-Output 'Verified MSI and NSIS install, launch and uninstall'
