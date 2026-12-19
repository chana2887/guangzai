@echo off
setlocal
if not exist "%~dp0Guangzai-V15.1.html" (
  echo Missing Guangzai-V15.1.html. Extract the complete V15.1 field package first.
  pause
  exit /b 1
)
start "" "%~dp0Guangzai-V15.1.html"
