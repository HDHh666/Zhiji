@echo off
chcp 65001 >nul
cd /d "%~dp0"
node scripts\launcher.cjs stop
if errorlevel 1 pause
