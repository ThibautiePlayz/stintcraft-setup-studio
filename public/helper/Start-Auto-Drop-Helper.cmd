@echo off
setlocal
title Stintcraft Auto Drop Helper

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed.
  echo.
  echo Install Node.js LTS from https://nodejs.org/ and run this file again.
  echo.
  pause
  exit /b 1
)

echo Starting Stintcraft Auto Drop Helper...
echo Keep this window open while you use Auto Drop. Press Ctrl+C to stop.
echo.
node "%~dp0stintcraft-helper.mjs" %*

echo.
echo The helper stopped. Read the message above if there was an error.
pause
