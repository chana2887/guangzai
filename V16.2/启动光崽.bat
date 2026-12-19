@echo off
cd /d "%~dp0"
if exist "app/dev_server.py" cd app
python -X utf8 -B dev_server.py --open
if errorlevel 1 pause
