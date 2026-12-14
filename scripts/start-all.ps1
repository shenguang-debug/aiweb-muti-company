$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$studio = Join-Path $root "kernel\var\studio.json"
$example = Join-Path $root "kernel\var\studio.example.json"
if (-not (Test-Path $studio) -and (Test-Path $example)) {
  Copy-Item $example $studio
}
$built = Join-Path $root "kernel\target\debug\ma-server.exe"
$bootstrap = Join-Path $root "kernel\bin\ma-server.exe"
if (Test-Path $built) {
  $kernel = $built
} elseif (Test-Path $bootstrap) {
  $kernel = $bootstrap
} else {
  throw "缺少内核。在 kernel 目录执行 cargo build -p ma-server。没有 Rust 时，才使用 kernel\bin\ma-server.exe。"
}

$kernelUp = netstat -ano | Select-String "127.0.0.1:4316\s+.*LISTENING"
if (-not $kernelUp) {
  $astroDist = Join-Path $root "apps\web\dist"
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = $kernel
  $psi.WorkingDirectory = Join-Path $root "kernel"
  $psi.Arguments = "serve --port 4316 --bind 127.0.0.1:4316 --web `"$astroDist`" --state var/state.json"
  $psi.UseShellExecute = $false
  [void][System.Diagnostics.Process]::Start($psi)
  Start-Sleep -Seconds 1
}

$webUp = netstat -ano | Select-String "127.0.0.1:4310\s+.*LISTENING"
if ($webUp) {
  & (Join-Path $PSScriptRoot "lan.ps1") -PrintOnly
  Write-Output "服务已经在监听。若要改用本目录，先停掉原来的进程。"
  exit 0
}

Set-Location $root
node scripts/start.mjs
