# 同一 WiFi 启动。
# 本机打开 http://127.0.0.1:4310
# 另一台电脑打开脚本打印的 http://192.168.x.x:4310
# 不绑定 0.0.0.0。内核只听本机内部端口 4316。
param([switch]$PrintOnly)

$ErrorActionPreference = "Stop"
$port = 4310
$kernelPort = 4316
$root = Split-Path -Parent $PSScriptRoot
$studio = Join-Path $root "kernel\var\studio.json"
$example = Join-Path $root "kernel\var\studio.example.json"
if (-not (Test-Path $studio) -and (Test-Path $example)) {
  Copy-Item $example $studio
}

function Test-PrivateIpv4([string]$Address) {
  $match = [regex]::Match($Address, '^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$')
  if (-not $match.Success) { return $false }
  $parts = @()
  foreach ($index in 1..4) { $parts += [int]$match.Groups[$index].Value }
  if ($parts | Where-Object { $_ -gt 255 }) { return $false }
  $a = $parts[0]
  $b = $parts[1]
  if ($a -eq 10) { return $true }
  if ($a -eq 192 -and $b -eq 168) { return $true }
  if ($a -eq 172 -and $b -ge 16 -and $b -le 31) { return $true }
  return $false
}

function Get-LanIpv4 {
  $skip = [regex]::new('vethernet|virtual|vmware|vbox|hyper-v|wsl|docker|tailscale|loopback|bluetooth|npcap|zerotier|singbox|clash', 'IgnoreCase')
  $wifi = [regex]::new('wi-?fi|wlan|wireless|无线', 'IgnoreCase')
  $ether = [regex]::new('以太网|ethernet', 'IgnoreCase')
  $found = New-Object System.Collections.Generic.List[object]
  foreach ($nic in [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) {
    if ($skip.IsMatch($nic.Name) -or $skip.IsMatch($nic.Description)) { continue }
    if ($nic.OperationalStatus -ne 'Up') { continue }
    foreach ($uni in $nic.GetIPProperties().UnicastAddresses) {
      if ($uni.Address.AddressFamily -ne [System.Net.Sockets.AddressFamily]::InterNetwork) { continue }
      $address = $uni.Address.ToString()
      if (-not (Test-PrivateIpv4 $address)) { continue }
      $rank = 2
      if ($wifi.IsMatch($nic.Name) -or $wifi.IsMatch($nic.Description)) { $rank = 0 }
      elseif ($ether.IsMatch($nic.Name) -or $ether.IsMatch($nic.Description)) { $rank = 1 }
      $found.Add([pscustomobject]@{ Rank = $rank; Address = $address; Name = $nic.Name })
    }
  }
  $best = $found | Sort-Object Rank, Address | Select-Object -First 1
  if ($best) { return $best.Address }
  return $null
}

function Test-Listening([string]$Address) {
  $pattern = [regex]::Escape("${Address}:$port") + '\s+.*LISTENING'
  return [bool](netstat -ano | Select-String -Pattern $pattern)
}

function Get-ListenerPid([string]$Address) {
  $line = netstat -ano | Select-String -Pattern ([regex]::Escape("${Address}:$port") + '\s+.*LISTENING') | Select-Object -First 1
  if (-not $line) { return $null }
  return [int](($line.ToString() -split '\s+')[-1])
}

$ip = Get-LanIpv4
Write-Output "本机    http://127.0.0.1:$port"
if ($ip) {
  $lanUrl = "http://${ip}:$port"
  Write-Output "局域网  $lanUrl"
  Write-Output "另一台电脑连同一个 WiFi，用浏览器打开上面的局域网地址。"
  try { Set-Clipboard -Value $lanUrl } catch { }
} else {
  Write-Output "没有抓到 10、192.168 或 172.16–31 的地址。先连上 WiFi，再运行这个脚本。"
}

if ($PrintOnly) { exit 0 }

$built = Join-Path $root "kernel\target\debug\ma-server.exe"
$bootstrap = Join-Path $root "kernel\bin\ma-server.exe"
if (Test-Path -LiteralPath $built) {
  $kernel = $built
} elseif (Test-Path -LiteralPath $bootstrap) {
  $kernel = $bootstrap
} else {
  throw "缺少内核。在 kernel 目录执行 cargo build -p ma-server。"
}

if (-not (netstat -ano | Select-String -Pattern ([regex]::Escape("127.0.0.1:$kernelPort") + '\s+.*LISTENING'))) {
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = $kernel
  $psi.WorkingDirectory = Join-Path $root "kernel"
  $psi.Arguments = "serve --port $kernelPort --bind 127.0.0.1:$kernelPort --web `"$(Join-Path $root 'apps\web\dist')`" --state var/state.json"
  $psi.UseShellExecute = $false
  [void][System.Diagnostics.Process]::Start($psi)
  Start-Sleep -Seconds 1
}

$webUp = Test-Listening "127.0.0.1"
$lanUp = $false
if ($ip) { $lanUp = Test-Listening $ip }
if ($webUp -and ((-not $ip) -or $lanUp)) {
  Write-Output "服务已经在听。另一台电脑打开上面的局域网地址。"
  exit 0
}

if ($webUp -and $ip -and -not $lanUp) {
  $procId = Get-ListenerPid "127.0.0.1"
  if ($procId) {
    Write-Output "网页还没听局域网地址，先关掉网页进程 $procId，再按当前地址重新打开。"
    Stop-Process -Id $procId -Force
    Start-Sleep -Seconds 1
  }
}

Set-Location -LiteralPath $root
node scripts/start.mjs
