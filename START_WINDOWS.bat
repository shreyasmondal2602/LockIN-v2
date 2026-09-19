@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if not errorlevel 1 goto use_py
where python >nul 2>nul
if not errorlevel 1 goto use_python
echo Python is not installed or is not on PATH.
echo Install Python 3.10 or newer from https://www.python.org/downloads/
echo Then reopen this file. See START_HERE.html for instructions.
goto finish
:use_py
py -3 server.py
goto finish
:use_python
python server.py
:finish
echo.
pause
