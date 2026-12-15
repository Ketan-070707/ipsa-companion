@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0" || exit /b 1
title IPSA Companion - IA en ligne
set "PYLAUNCHER_ALLOW_INSTALL="
py -3 -I -c "import sys; sys.exit(sys.version_info < (3, 11))" >nul 2>nul
if errorlevel 1 goto pythonexe
py -3 -X utf8 -I -B backend\server.py --cloud --open
goto done
:pythonexe
python -X utf8 -I -B backend\server.py --cloud --open
:done
if errorlevel 1 pause
popd
