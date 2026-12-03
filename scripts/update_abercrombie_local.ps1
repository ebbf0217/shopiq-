# Refresh data/abercrombie.json from this PC and push it.
#
# Abercrombie & Fitch answers scripts with a browser check, so GitHub Actions cannot
# read it. A Windows scheduled task ("SHOPIQ abercrombie") runs this once a day: a
# Chrome window opens, reads six listing pages and closes (about a minute).
# Log: %LOCALAPPDATA%\shopiq\update_abercrombie.log

$ErrorActionPreference = 'Continue'
$repo   = Split-Path -Parent $PSScriptRoot
$python = 'C:\Users\cjy55\AppData\Local\Python\pythoncore-3.14-64\python.exe'
$git    = 'C:\Program Files\Git\cmd\git.exe'
$env:Path = "$env:APPDATA\npm;C:\Program Files\nodejs;$env:Path"   # playwright-cli and node
$logDir = Join-Path $env:LOCALAPPDATA 'shopiq'
New-Item -ItemType Directory -Force $logDir | Out-Null
$log = Join-Path $logDir 'update_abercrombie.log'

function Write-Log($msg) { "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')  $msg" | Out-File -Append -Encoding utf8 $log }

Set-Location $repo
Write-Log 'start'
& $git pull -q --rebase --autostash 2>&1 | ForEach-Object { Write-Log "pull: $_" }

$out = & $python -B -X utf8 scripts\fetch_abercrombie_local.py 2>&1
$out | ForEach-Object { Write-Log "fetch: $_" }
if ($LASTEXITCODE -ne 0) { Write-Log 'fetch failed, nothing pushed'; exit 1 }

& $git add data/abercrombie.json
& $git diff --cached --quiet
if ($LASTEXITCODE -eq 0) { Write-Log 'no change'; exit 0 }

& $git -c user.name='shopiq-bot' -c user.email='41898282+github-actions[bot]@users.noreply.github.com' `
    commit -q -m "Update Abercrombie listings $(Get-Date -Format 'yyyy-MM-dd') (from local task)" 2>&1 | ForEach-Object { Write-Log "commit: $_" }
& $git pull -q --rebase --autostash 2>&1 | ForEach-Object { Write-Log "pull: $_" }
& $git push -q 2>&1 | ForEach-Object { Write-Log "push: $_" }
if ($LASTEXITCODE -ne 0) { Write-Log 'push failed'; exit 1 }
Write-Log 'pushed'
