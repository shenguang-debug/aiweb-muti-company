# 只打 0.3.0.1（money）预览 zip：exe + 说明，不含源代码。
$ErrorActionPreference = 'Stop'
$Root = Split-Path $PSScriptRoot -Parent
$Kernel = Join-Path $Root 'kernel'
$Version = '0.3.0.1'
$OutDir = Join-Path $Root 'dist-preview'
$Stage = Join-Path $OutDir 'qp-money-preview-stage'
$Zip = Join-Path $OutDir "qp-money-$Version-preview-win64.zip"

Push-Location $Kernel
try {
    cargo build -p ma-money --release --offline
} finally {
    Pop-Location
}

$Exe = Join-Path $Kernel 'target\release\qp-money.exe'
if (-not (Test-Path $Exe)) { throw "未找到 $Exe" }

Remove-Item $Stage -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Path $Stage | Out-Null
Copy-Item $Exe (Join-Path $Stage 'qp-money.exe')
Set-Content -Path (Join-Path $Stage 'VERSION') -Value "$Version-preview-money" -Encoding UTF8
$readme = @"
清排智造 · 财务简介预览（money）$Version

参考摘录，不是本案例已确认的产品参数、成本、报价或验收标准。数值未确认。

用法：
  qp-money.exe brief --var <内核 var 目录>

示例（仓库根目录解压后）：
  qp-money.exe brief --var ..\..\..\kernel\var

输出：Markdown 摘要写到标准输出。
本 zip 不含源代码，仅预览可执行文件。
"@
Set-Content -Path (Join-Path $Stage '使用说明.txt') -Value $readme -Encoding UTF8

New-Item -ItemType Directory -Path $OutDir -Force | Out-Null
if (Test-Path $Zip) { Remove-Item $Zip -Force }
Compress-Archive -Path (Join-Path $Stage '*') -DestinationPath $Zip -Force
Remove-Item $Stage -Recurse -Force
Write-Output $Zip