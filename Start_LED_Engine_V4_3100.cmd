@echo off
cd /d "%~dp0"
set "PORT=3100"
start "" "%SystemRoot%\System32\wscript.exe" "%~dp0launch.vbs"
exit /b 0

