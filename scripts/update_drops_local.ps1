# Refresh data/releases.json from this PC and push it.
#
# SupremeCommunity and PalaceCommunity sit behind Cloudflare, which turns away
# GitHub Actions runners but answers a home connection. A Windows scheduled task
# ("SHOPIQ drops") runs this every Thursday and Friday.
# Log: %LOCALAPPDATA%\shopiq\update_drops.log

$ErrorActionPreference = 'Continue'
$repo   = Split-Path -Parent $PSScriptRoot
$python = 'C:\Users\cjy55\AppData\Local\Python\pythoncore-3.14-64\python.exe'
$git    = 'C:\Program Files\Git\cmd\git.exe'
$logDir = Join-Path $env:LOCALAPPDATA 'shopiq'
New-Item -ItemType Directory -Force $logDir | Out-Null
$log = Join-Path $logDir 'update_drops.log'

function Write-Log($msg) { "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')  $msg" | Out-File -Append -Encoding utf8 $log }

Set-Location $repo
Write-Log 'start'
& $git pull -q --rebase --autostash 2>&1 | ForEach-Object { Write-Log "pull: $_" }

$out = & $python -X utf8 scripts\fetch_drops.py 2>&1
$out | ForEach-Object { Write-Log "fetch: $_" }
if ($LASTEXITCODE -ne 0) { Write-Log 'fetch failed, nothing pushed'; exit 1 }

& $git add data/releases.json
& $git diff --cached --quiet
if ($LASTEXITCODE -eq 0) { Write-Log 'no change'; exit 0 }

& $git -c user.name='shopiq-bot' -c user.email='41898282+github-actions[bot]@users.noreply.github.com' `
    commit -q -m "Update droplists $(Get-Date -Format 'yyyy-MM-dd') (from local task)" 2>&1 | ForEach-Object { Write-Log "commit: $_" }
& $git pull -q --rebase --autostash 2>&1 | ForEach-Object { Write-Log "pull: $_" }
& $git push -q 2>&1 | ForEach-Object { Write-Log "push: $_" }
if ($LASTEXITCODE -ne 0) { Write-Log 'push failed'; exit 1 }
Write-Log 'pushed'
