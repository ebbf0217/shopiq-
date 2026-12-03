# Shared by the scheduled tasks on this PC (update_*_local.ps1): run one fetch script,
# and push its data file if it changed. Dot-source this file, then call Invoke-FetchAndPush.
# Logs go to %LOCALAPPDATA%\shopiq\update_<Name>.log

function Invoke-FetchAndPush {
    param(
        [Parameter(Mandatory)] [string] $Name,       # log name and task label, e.g. 'drops'
        [Parameter(Mandatory)] [string] $Script,     # fetch script under scripts\
        [Parameter(Mandatory)] [string] $DataFile,   # file the script writes, e.g. 'data/releases.json'
        [Parameter(Mandatory)] [string] $Message     # commit message, the date is added
    )
    $ErrorActionPreference = 'Continue'
    $repo   = Split-Path -Parent $PSScriptRoot
    $python = 'C:\Users\cjy55\AppData\Local\Python\pythoncore-3.14-64\python.exe'
    $git    = 'C:\Program Files\Git\cmd\git.exe'
    $env:Path = "$env:APPDATA\npm;C:\Program Files\nodejs;$env:Path"   # playwright-cli and node
    $logDir = Join-Path $env:LOCALAPPDATA 'shopiq'
    New-Item -ItemType Directory -Force $logDir | Out-Null
    $log = Join-Path $logDir "update_$Name.log"
    function Write-Log($msg) { "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')  $msg" | Out-File -Append -Encoding utf8 $log }

    Set-Location $repo
    Write-Log 'start'
    & $git pull -q --rebase --autostash 2>&1 | ForEach-Object { Write-Log "pull: $_" }

    & $python -B -X utf8 "scripts\$Script" 2>&1 | ForEach-Object { Write-Log "fetch: $_" }
    if ($LASTEXITCODE -ne 0) { Write-Log 'fetch failed, nothing pushed'; exit 1 }

    & $git add $DataFile
    & $git diff --cached --quiet
    if ($LASTEXITCODE -eq 0) { Write-Log 'no change'; exit 0 }

    & $git -c user.name='shopiq-bot' -c user.email='41898282+github-actions[bot]@users.noreply.github.com' `
        commit -q -m "$Message $(Get-Date -Format 'yyyy-MM-dd') (from local task)" 2>&1 | ForEach-Object { Write-Log "commit: $_" }
    & $git pull -q --rebase --autostash 2>&1 | ForEach-Object { Write-Log "pull: $_" }
    & $git push -q 2>&1 | ForEach-Object { Write-Log "push: $_" }
    if ($LASTEXITCODE -ne 0) { Write-Log 'push failed'; exit 1 }
    Write-Log 'pushed'
}
