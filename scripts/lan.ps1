param([switch]$PrintOnly)

$ErrorActionPreference = "Stop"
$port = 4310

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
  $skip = [regex]'vethernet|virtual|vmware|vbox|hyper-v|wsl|docker|tailscale|loopback|bluetooth|npcap|zerotier|singbox|clash'
  $wifi = [regex]'wi-?fi|wlan|wireless'
  $ether = [regex]'以太网|ethernet'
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

$ip = Get-LanIpv4
$localUrl = "http://127.0.0.1:$port"
$lanUrl = $null
if ($ip) { $lanUrl = "http://${ip}:$port" }

Write-Output "本机  $localUrl"
if ($lanUrl) {
  Write-Output "局域网  $lanUrl"
  try { Set-Clipboard -Value $lanUrl } catch { }
} else {
  Write-Output "没有抓到局域网地址。WiFi 上还没有 10、192.168 或 172.16–31 网段的地址。"
}

if ($PrintOnly) { exit 0 }

$webUp = Test-Listening "127.0.0.1"
$lanUp = $false
if ($ip) { $lanUp = Test-Listening $ip }

if ($webUp -and ((-not $ip) -or $lanUp)) {
  if ($lanUrl) { Write-Output "服务已经听在这个地址上。另一台电脑打开上面的局域网地址。" }
  exit 0
}

if ($webUp -and $ip -and -not $lanUp) {
  $line = netstat -ano | Select-String -Pattern ([regex]::Escape("127.0.0.1:$port") + '\s+.*LISTENING') | Select-Object -First 1
  $procId = [int](($line.ToString() -split '\s+')[-1])
  Write-Output "网页端口还没听局域网，先关掉 $procId 再重新打开。"
  Stop-Process -Id $procId -Force
  Start-Sleep -Seconds 1
}

& (Join-Path $PSScriptRoot "start-all.ps1")
