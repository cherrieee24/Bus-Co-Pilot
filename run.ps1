# Bus Co-Pilot launcher for Windows PowerShell
# Usage: .\run.ps1
# Automatically keeps Python venv, npm packages, and frontend build up to date.
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

$venvPython = Join-Path $PSScriptRoot ".venv\Scripts\python.exe"
if (-not (Test-Path $venvPython)) {
    Write-Host "Creating Python virtual environment (.venv)..." -ForegroundColor Cyan
    python -m venv .venv
}

$needPip = $false
& $venvPython -c "import fastapi, uvicorn, pandas, sklearn, joblib" 2>$null
if ($LASTEXITCODE -ne 0) { $needPip = $true }
if ($needPip) {
    Write-Host "Installing Python dependencies from requirements.txt..." -ForegroundColor Cyan
    & $venvPython -m pip install -r requirements.txt
}

$frontendDir = Join-Path $PSScriptRoot "frontend"
$nodeModules = Join-Path $frontendDir "node_modules"
$distIndex = Join-Path $frontendDir "dist\index.html"

if (-not (Test-Path $nodeModules)) {
    Write-Host "Installing frontend dependencies (npm install)..." -ForegroundColor Cyan
    Push-Location $frontendDir
    npm.cmd install
    Pop-Location
}

# Rebuild automatically if dist is missing OR any source file is newer than dist/index.html
$needBuild = -not (Test-Path $distIndex)
if (-not $needBuild) {
    $distTime = (Get-Item $distIndex).LastWriteTimeUtc
    $newer = Get-ChildItem -Path (Join-Path $frontendDir "src"), (Join-Path $frontendDir "index.html"), (Join-Path $frontendDir "package.json") -Recurse -File -ErrorAction SilentlyContinue |
        Where-Object { $_.LastWriteTimeUtc -gt $distTime } |
        Select-Object -First 1
    if ($newer) {
        $needBuild = $true
        Write-Host "Frontend source changes detected ($($newer.Name)); rebuilding..." -ForegroundColor Cyan
    }
}

if ($needBuild) {
    Write-Host "Building frontend (npm run build)..." -ForegroundColor Cyan
    Push-Location $frontendDir
    npm.cmd run build
    Pop-Location
}

Write-Host "Starting Bus Co-Pilot at http://localhost:8540 ..." -ForegroundColor Green
Write-Host "  Bus Co-Pilot UI : http://localhost:8540/"
Write-Host "  API docs        : http://localhost:8540/docs"
& $venvPython server.py
