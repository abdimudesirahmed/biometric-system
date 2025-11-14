param()

Write-Host "Setting OpenCV env and running opencv4nodejs install script (diagnostic)..." -ForegroundColor Cyan

$buildRoot = 'C:\opencv\build'
$include = Join-Path $buildRoot 'include'
$lib = Join-Path $buildRoot 'x64\vc16\lib'
$bin = Join-Path $buildRoot 'x64\vc16\bin'

$Env:OPENCV_DIR = $buildRoot
$Env:OPENCV4NODEJS_OPENCV_DIR = $buildRoot
if (Test-Path $include) { $Env:OPENCV_INCLUDE_DIR = $include }
if (Test-Path $lib) { $Env:OPENCV_LIB_DIR = $lib }
if (Test-Path $bin) { $Env:OPENCV_BIN_DIR = $bin; $Env:PATH = "$bin;$Env:PATH" }
$Env:OPENCV4NODEJS_DISABLE_AUTOBUILD = '1'

Push-Location (Join-Path $PSScriptRoot 'node_modules\opencv4nodejs')
Write-Host "Running node ./install/install.js in" (Get-Location)
node ./install/install.js
$rc = $LASTEXITCODE
Pop-Location
if ($rc -ne 0) { Write-Host "install script exited with code $rc" -ForegroundColor Red; exit $rc }
Write-Host "install script finished" -ForegroundColor Green
