@echo off
title DEADZONE PvP Multiplayer Server
echo ========================================================
echo    DEADZONE - 3D MULTIPLAYER PvP DEATHMATCH SERVER
echo ========================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [!] Node.js was not detected in PATH.
    echo [*] Note: The game already supports Free Cloud P2P matchmaking
    echo     using PeerJS directly in your browser without needing Node.js!
    echo.
    echo [*] If you want to run the dedicated Node.js server locally,
    echo     install Node.js from https://nodejs.org or via winget:
    echo     winget install OpenJS.NodeJS
    echo.
    pause
    exit /b 1
)

if not exist node_modules (
    echo [*] Installing dependencies (express, socket.io)...
    call npm install
)

echo [*] Starting Deadzone Multiplayer Server on port 3000...
echo [*] Open http://localhost:3000 in your browser!
echo.
node server.js
pause

