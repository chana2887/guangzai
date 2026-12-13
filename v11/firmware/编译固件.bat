@echo off
setlocal
cd /d "%~dp0"
where pio >nul 2>nul
if errorlevel 1 (
  if not exist "%USERPROFILE%\.platformio\penv\Scripts\platformio.exe" (
    echo PlatformIO Core was not found. See docs/esp32-handoff.md for Arduino IDE.
    pause
    exit /b 1
  )
  "%USERPROFILE%\.platformio\penv\Scripts\platformio.exe" run -e esp32dev
) else (
  pio run -e esp32dev
)
if errorlevel 1 (
  echo Build failed. No firmware was uploaded.
  pause
  exit /b 1
)
echo Build OK. No firmware was uploaded.
pause
