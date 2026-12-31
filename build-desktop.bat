@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 22.12 or newer is required to build the desktop installer.
  echo Install Node.js from https://nodejs.org/ and run this file again.
  pause
  exit /b 1
)
where npm >nul 2>nul
if errorlevel 1 (
  echo npm was not found. Reinstall Node.js with npm included, then try again.
  pause
  exit /b 1
)
for /f "tokens=1,2 delims=v." %%a in ('node --version') do (
  set NODE_MAJOR=%%a
  set NODE_MINOR=%%b
)
if %NODE_MAJOR% LSS 22 (
  echo Node.js 22.12 or newer is required to build the desktop installer.
  pause
  exit /b 1
)
if %NODE_MAJOR% EQU 22 if %NODE_MINOR% LSS 12 (
  echo Node.js 22.12 or newer is required to build the desktop installer.
  pause
  exit /b 1
)
call npm ci
if errorlevel 1 exit /b 1
call npm run dist:win
if errorlevel 1 exit /b 1
echo Installer created in the dist folder.
pause
