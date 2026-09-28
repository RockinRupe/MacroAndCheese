@echo off
rem Starts the server unless it is already up.
rem
rem The task re-runs every 5 minutes so a crash recovers, and the hidden launcher returns
rem immediately rather than staying attached, so Task Scheduler's own "one instance at a
rem time" rule cannot see a running server. Without this check each tick would start a
rem second server, which would fail on the taken port and fill the log every 5 minutes.
cd /d "%~dp0.."

netstat -ano | findstr /c:":5175 " | findstr /c:"LISTENING" >nul
if %errorlevel%==0 exit /b 0

npm start >> logs\server.log 2>&1
