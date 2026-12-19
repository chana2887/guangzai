@echo off
setlocal
pushd "%~dp0v12" || exit /b 1
where py >nul 2>&1
if errorlevel 1 (
  python -X utf8 build_offline.py
) else (
  py -3 -X utf8 build_offline.py
)
if errorlevel 1 (
  echo Build failed. Check Python 3.10+ and unpack the full repository.
  pause
  popd
  exit /b 1
)
start "" "%~dp0Guangzai-V12.html"
popd
