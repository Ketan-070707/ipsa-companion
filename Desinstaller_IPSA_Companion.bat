@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0" || exit /b 1
call installer\launcher.bat uninstall
set "result=%errorlevel%"
popd
pause
exit /b %result%
