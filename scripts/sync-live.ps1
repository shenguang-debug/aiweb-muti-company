# 把本仓库的源码和网页产物拷到正在跑的目录。不拷密钥、会话和附件目录。
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Live = $env:QINGPAI_LIVE
if (-not $Live) {
  $guess = Join-Path (Split-Path $Root -Parent) "新建文件夹 (3)\GitHub\qingpai"
  if (Test-Path (Join-Path $guess "kernel\Cargo.toml")) { $Live = $guess }
}
if (-not $Live) {
  throw "请设置 QINGPAI_LIVE，指向正在运行的 qingpai 目录。"
}
if (-not (Test-Path (Join-Path $Live "kernel\Cargo.toml"))) {
  throw "QINGPAI_LIVE 不是内核仓库：$Live"
}

function CopyTree($from, $to) {
  if (-not (Test-Path $from)) { return }
  New-Item -ItemType Directory -Force -Path $to | Out-Null
  robocopy $from $to /E /NFL /NDL /NJH /NJS /nc /ns /np /XD node_modules target .astro | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "robocopy $from 失败 $LASTEXITCODE" }
}

CopyTree (Join-Path $Root "apps\web\src") (Join-Path $Live "apps\web\src")
CopyTree (Join-Path $Root "apps\web\dist") (Join-Path $Live "apps\web\dist")
CopyTree (Join-Path $Root "kernel\modules") (Join-Path $Live "kernel\modules")
CopyTree (Join-Path $Root "docs") (Join-Path $Live "docs")
CopyTree (Join-Path $Root "scripts") (Join-Path $Live "scripts")
Copy-Item -Force (Join-Path $Root "README.md") (Join-Path $Live "README.md")
Copy-Item -Force (Join-Path $Root "kernel\Cargo.toml") (Join-Path $Live "kernel\Cargo.toml")
if (Test-Path (Join-Path $Root "kernel\Cargo.lock")) {
  Copy-Item -Force (Join-Path $Root "kernel\Cargo.lock") (Join-Path $Live "kernel\Cargo.lock")
}
foreach ($name in @("start.cmd", "start-lan.cmd")) {
  $file = Join-Path $Root $name
  if (Test-Path $file) { Copy-Item -Force $file (Join-Path $Live $name) }
}
Write-Output $Live
