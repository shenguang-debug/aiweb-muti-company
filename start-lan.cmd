@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 清排智造 · 局域网
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-lan.ps1"
echo.
pause
