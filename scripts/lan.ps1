param([switch]$PrintOnly)

& (Join-Path $PSScriptRoot "start-lan.ps1") @PSBoundParameters
