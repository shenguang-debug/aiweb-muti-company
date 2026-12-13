# 本地检查：网页能编过，内核自测能过。不启动服务，不读密钥。
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
if (-not (Test-Path (Join-Path $Root "node_modules\typescript"))) {
  throw "先在仓库根目录执行 npm ci。"
}
npm run check -w @platform/api
npm run build -w @platform/web
Set-Location (Join-Path $Root "kernel")
cargo test -p ma-server --offline --lib -- --test-threads=1
Write-Output "check ok"
