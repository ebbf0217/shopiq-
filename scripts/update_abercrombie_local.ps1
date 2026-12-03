# Refresh data/abercrombie.json from this PC and push it.
#
# Abercrombie & Fitch answers scripts with a browser check, so GitHub Actions cannot
# read it. A Windows scheduled task ("SHOPIQ abercrombie") runs this once a day: a
# Chrome window opens, reads the listing pages and closes (about a minute).
# Log: %LOCALAPPDATA%\shopiq\update_abercrombie.log

. "$PSScriptRoot\local_push.ps1"
Invoke-FetchAndPush -Name 'abercrombie' -Script 'fetch_abercrombie_local.py' `
    -DataFile 'data/abercrombie.json' -Message 'Update Abercrombie listings'
