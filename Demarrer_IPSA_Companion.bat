@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0" || exit /b 1
call installer\launcher.bat start
set "result=%errorlevel%"
popd
if not "%result%"=="0" pause
exit /b %result%
