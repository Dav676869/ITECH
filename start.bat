@echo off
REM iTECify Startup Script for Windows

echo.
echo ========================================
echo   iTECify - Collaborative Code Editor
echo ========================================
echo.

REM Check if Node.js is installed
node --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is not installed.
    echo Please download and install Node.js 16+ from: https://nodejs.org
    pause
    exit /b 1
)

echo [OK] Node.js version: 
node --version

REM Check if npm is installed
npm --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] npm is not installed.
    pause
    exit /b 1
)

echo [OK] npm version:
npm --version
echo.

REM Install dependencies
echo [*] Installing dependencies...
call npm install

if %errorlevel% neq 0 (
    echo [ERROR] Failed to install dependencies
    pause
    exit /b 1
)

echo [OK] Dependencies installed successfully
echo.

REM Create projects directory
if not exist "projects" (
    echo [*] Creating projects directory...
    mkdir projects
)

REM Start server
echo.
echo ========================================
echo   Starting iTECify Server...
echo ========================================
echo.
echo Server will run on: http://localhost:3000
echo.

call npm start

pause
