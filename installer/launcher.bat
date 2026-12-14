@echo off
setlocal EnableExtensions DisableDelayedExpansion
title IPSA Companion
set "PYLAUNCHER_ALLOW_INSTALL="
py -3 -I -c "import sys; sys.exit(sys.version_info < (3, 11))" >nul 2>nul
if not errorlevel 1 goto pythonlauncher
python -I -c "import sys; sys.exit(sys.version_info < (3, 11))" >nul 2>nul
if not errorlevel 1 goto pythonexe
echo Python 3.11 ou plus recent est necessaire.
echo Installez Python depuis https://www.python.org/downloads/windows/
echo Consultez docs\installation.md puis relancez le fichier BAT.
exit /b 1
:pythonlauncher
py -3 -X utf8 -I -B installer\manage.py "%~1"
exit /b %errorlevel%
:pythonexe
python -X utf8 -I -B installer\manage.py "%~1"
exit /b %errorlevel%
