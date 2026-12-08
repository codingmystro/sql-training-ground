@echo off
setlocal
cd /d "%~dp0"
node "%~dp0scripts\stop-app.mjs"
timeout /t 2 >nul
