param()

Write-Host "Setting OpenCV environment variables and running npm rebuild opencv4nodejs..." -ForegroundColor Cyan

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

Write-Host "Environment variables:" -ForegroundColor Green
Write-Host "  OPENCV_DIR = $Env:OPENCV_DIR"
Write-Host "  OPENCV_INCLUDE_DIR = $Env:OPENCV_INCLUDE_DIR"
Write-Host "  OPENCV_LIB_DIR = $Env:OPENCV_LIB_DIR"
Write-Host "  OPENCV_BIN_DIR = $Env:OPENCV_BIN_DIR"

Write-Host "Running: npm --prefix server rebuild opencv4nodejs --build-from-source --loglevel silly" -ForegroundColor Yellow

Push-Location (Join-Path $PSScriptRoot '.')
& npm rebuild opencv4nodejs --build-from-source --loglevel silly
$exit = $LASTEXITCODE
Pop-Location
if ($exit -ne 0) {
  Write-Host "npm exited with code $exit" -ForegroundColor Red
  exit $exit
}

Write-Host "Rebuild finished." -ForegroundColor Green
