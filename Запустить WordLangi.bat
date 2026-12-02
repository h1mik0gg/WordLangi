@echo off
setlocal
title WordLangi - Start
cd /d "%~dp0" set "PATH=%~dp0node-portable;%PATH%"

echo.
echo ============================================
echo                 WORDLANGI
echo ============================================
echo.

where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js was not found.
    echo Install Node.js 22.5 or newer from https://nodejs.org/
    pause
    exit /b 1
)

node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=5)?0:1)"
if errorlevel 1 (
    echo [ERROR] Node.js 22.5 or newer is required.
    pause
    exit /b 1
)

if not exist "node_modules\express\package.json" (
    echo Installing project dependencies...
    call npm install
    if errorlevel 1 (
        echo [ERROR] Dependency installation failed.
        pause
        exit /b 1
    )
)

echo.
echo Starting WordLangi...
echo Website: http://localhost:3000
echo Press Ctrl+C to stop the server.
echo.

start "" "http://localhost:3000"
call npm start

echo.
echo Server stopped.
pause
