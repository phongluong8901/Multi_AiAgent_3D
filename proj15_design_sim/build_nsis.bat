@echo off
title RoboCAD Studio — Build NSIS Installer
setlocal
cd /d "%~dp0"

set "PATH=%USERPROFILE%\.cargo\bin;C:\msys64\ucrt64\bin;%PATH%"

echo [INFO] Building RoboCAD Studio v5.0.0 Windows NSIS installer...
pushd apps\desktop
cargo tauri build --bundles nsis --target x86_64-pc-windows-gnu
if errorlevel 1 (
    echo [ERROR] NSIS build failed.
    popd
    exit /b 1
)
popd

echo [SUCCESS] NSIS installer ready in apps\desktop\src-tauri\target\x86_64-pc-windows-gnu\release\bundle\nsis\
endlocal
