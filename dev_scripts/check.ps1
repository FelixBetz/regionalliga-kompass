# Runs all checks of this repo in a fixed order and reports each stage.
# It is the one place for the commands: /pruefen, the git hook and a CI all call it.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File dev_scripts/check.ps1          all stages
#   powershell -NoProfile -ExecutionPolicy Bypass -File dev_scripts/check.ps1 -Quick   format and lint only
#
# Exit code 0 only if every stage that ran passed. The checks change nothing. Every stage runs, even after an
# earlier one failed. The site has no build step, so there is no build stage.

param([switch]$Quick)

$ErrorActionPreference = 'Continue'
Set-Location (Split-Path $PSScriptRoot -Parent)

# Runs a native command and fails the stage if it ends with an exit code other than 0.
function Invoke-Checked([scriptblock]$Block) {
    $global:LASTEXITCODE = 0
    & $Block | Out-Host
    if ($LASTEXITCODE -ne 0) { throw "exit code $LASTEXITCODE`: $Block" }
}

# Fails the stage if a check lists anything.
function Assert-Empty($Output, [string]$Message) {
    if ($Output) {
        $Output | ForEach-Object { Write-Host "  $_" }
        throw $Message
    }
}

# Text files of the repo: tracked and new ones, without ignored files and without the generated snapshots.
function Get-TextFiles {
    git ls-files --cached --others --exclude-standard |
        Where-Object { $_ -notmatch '^data/' -and $_ -match '\.(js|mjs|css|html|md|ps1|json|svg)$|^(LICENSE|\.git\w+|\.editorconfig|\.githooks/.*)$' } |
        Where-Object { Test-Path $_ }
}

$stages = [ordered]@{
    format = {
        # No formatter is set for JavaScript yet; these are the rules of .editorconfig and of the text style.
        $problems = foreach ($f in Get-TextFiles) {
            $text = [IO.File]::ReadAllText((Resolve-Path $f))
            if ($text.Length -and -not $text.EndsWith("`n")) { "${f}: no newline at end of file" }
            if ($f -notmatch '\.md$' -and $text -match '(?m)[ \t]+\r?$') { "${f}: trailing whitespace" }
            if ($f -match '\.(js|mjs|css|html)$' -and $text -match "`t") { "${f}: tab character" }
            if ($text.Contains([string][char]0x2014)) { "${f}: long dash (U+2014)" }
        }
        Assert-Empty $problems 'text style'
    }
    lint   = {
        # Syntax check of every script with Node, without running it.
        foreach ($f in git ls-files --cached --others --exclude-standard -- '*.js' '*.mjs') {
            Invoke-Checked ({ node --check $f }.GetNewClosure())
        }
    }
    test   = {
        Invoke-Checked { node --test }
    }
}

$results = foreach ($name in $stages.Keys) {
    if ($Quick -and $name -notin 'format', 'lint') { continue }
    Write-Host "== $name" -ForegroundColor Cyan
    $watch = [Diagnostics.Stopwatch]::StartNew()
    $ok = $true
    try { & $stages[$name] | Out-Host }
    catch {
        Write-Host "  $($_.Exception.Message)" -ForegroundColor Red
        $ok = $false
    }
    [pscustomobject]@{
        Stage   = $name
        Result  = $(if ($ok) { 'ok' } else { 'FAILED' })
        Seconds = [math]::Round($watch.Elapsed.TotalSeconds, 1)
    }
}

$results | Format-Table -AutoSize | Out-Host
$failed = @($results | Where-Object { $_.Result -ne 'ok' })
if ($failed.Count -gt 0) {
    Write-Host "check failed: $(($failed | ForEach-Object { $_.Stage }) -join ', ')" -ForegroundColor Red
    exit 1
}
Write-Host 'check passed' -ForegroundColor Green
exit 0
