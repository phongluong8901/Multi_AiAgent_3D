@echo off
title RoboCAD Studio PC Launcher
cd /d "%~dp0"

if not exist "apps\desktop\dist\index.html" (
    echo [INFO] Building RoboCAD Studio frontend bundle...
    pushd apps\desktop
    call npm run build
    popd
)

echo [INFO] Launching RoboCAD Studio Native PC App...
"engines\.venv\Scripts\python.exe" "desktop_app.py" %*
if errorlevel 1 (
    echo [ERROR] RoboCAD Studio exited with an error.
    pause
)
