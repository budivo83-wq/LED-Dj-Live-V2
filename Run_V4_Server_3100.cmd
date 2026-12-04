@echo off
cd /d "%~dp0"
set "PORT=3100"
echo Starting LED Dj Live V4 server on http://localhost:3100/
node server.js
pause

