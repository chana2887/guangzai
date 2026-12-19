@echo off
setlocal
if not exist "%~dp0Guangzai-V13.html" (
  echo Missing Guangzai-V13.html. Extract the full ZIP or see v13/HANDOFF.md.
  pause
  exit /b 1
)
start "" "%~dp0Guangzai-V13.html"
