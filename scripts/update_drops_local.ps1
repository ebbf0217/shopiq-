# Refresh data/releases.json from this PC and push it.
#
# SupremeCommunity and PalaceCommunity sit behind Cloudflare, which turns away
# GitHub Actions runners but answers a home connection. A Windows scheduled task
# ("SHOPIQ drops") runs this every Thursday and Friday.
# Log: %LOCALAPPDATA%\shopiq\update_drops.log

. "$PSScriptRoot\local_push.ps1"
Invoke-FetchAndPush -Name 'drops' -Script 'fetch_drops.py' `
    -DataFile 'data/releases.json' -Message 'Update droplists'
