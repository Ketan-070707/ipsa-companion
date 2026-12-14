@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0" || exit /b 1
call installer\launcher.bat check
set "result=%errorlevel%"
popd
pause
exit /b %result%
