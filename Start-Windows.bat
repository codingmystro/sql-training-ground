@echo off
setlocal
cd /d "%~dp0"
echo Starting SQL Training Ground...
node "%~dp0scripts\launch-app.mjs"
if errorlevel 1 (
  echo.
  echo Failed to start SQL Training Ground. Please make sure Docker Desktop and Node.js are installed.
  pause
)
