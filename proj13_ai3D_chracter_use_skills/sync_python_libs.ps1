<#
.SYNOPSIS
    Sync Python dependencies from requirements.txt into .venv (dev) and python_embed (build).
.EXAMPLE
    .\sync_python_libs.ps1
    .\sync_python_libs.ps1 -Target venv
    .\sync_python_libs.ps1 -Target embed
    .\sync_python_libs.ps1 -VerifyOnly
#>
param(
    [ValidateSet("all", "venv", "embed")]
    [string]$Target = "all",
    [switch]$VerifyOnly
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$ReqFile = Join-Path $ProjectRoot "requirements.txt"
$VenvDir = Join-Path $ProjectRoot ".venv"
$VenvPython = Join-Path $VenvDir "Scripts\python.exe"
$EmbedPython = Join-Path $ProjectRoot "ai-desktop-mate\src-tauri\resources\python_embed\python.exe"

if (-not (Test-Path $ReqFile)) {
    Write-Host "[ERROR] Khong tim thay file requirements.txt tai: $ReqFile" -ForegroundColor Red
    exit 1
}

$CheckModulesScript = @'
import importlib.util, sys
mods = [
    "PIL", "bs4", "curl_cffi", "ddgs", "docx", "dotenv", "httpx", "ics",
    "jsonschema", "lxml", "markitdown", "matplotlib", "mss", "openpyxl",
    "pandas", "playwright", "pptx", "psutil", "pyautogui", "pycaw",
    "pygetwindow", "pypdf", "pyperclip", "pytest", "qrcode", "requests",
    "trafilatura", "uiautomation", "websocket", "win32com", "youtube_transcript_api"
]
missing = [m for m in mods if importlib.util.find_spec(m) is None]
print(f"[CHECK] Installed {len(mods) - len(missing)}/{len(mods)} skill modules.")
if missing:
    print("[WARN] Missing modules: " + ", ".join(missing))
    sys.exit(2)
print("[SUCCESS] All skill modules are available.")
'@

function Sync-PythonEnv {
    param(
        [string]$Label,
        [string]$PythonExe
    )

    if (-not (Test-Path $PythonExe)) {
        Write-Host "[WARN] Bo qua $Label (khong tim thay: $PythonExe)" -ForegroundColor Yellow
        return
    }

    Write-Host "[INFO] [$Label] Python: $PythonExe" -ForegroundColor Cyan

    if (-not $VerifyOnly) {
        Write-Host "[INFO] [$Label] Dang cai dat / cap nhat thu vien tu requirements.txt..." -ForegroundColor Cyan
        & $PythonExe -m pip install --upgrade pip --disable-pip-version-check
        & $PythonExe -m pip install -r $ReqFile --disable-pip-version-check
        if ($LASTEXITCODE -ne 0) {
            Write-Host "[ERROR] [$Label] Cai dat that bai (exit code $LASTEXITCODE)." -ForegroundColor Red
            exit $LASTEXITCODE
        }
    }

    $CheckModulesScript | & $PythonExe -
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[WARN] [$Label] Mot so module chua co san." -ForegroundColor Yellow
    }
}

if ($Target -eq "all" -or $Target -eq "venv") {
    if (-not (Test-Path $VenvPython) -and -not $VerifyOnly) {
        Write-Host "[INFO] [venv] Chua co .venv tai $VenvDir -> dang tao moi..." -ForegroundColor Cyan
        python -m venv $VenvDir
        if ($LASTEXITCODE -ne 0) {
            Write-Host "[ERROR] [venv] Khong the tao .venv. Hay dam bao python da co trong PATH." -ForegroundColor Red
            exit $LASTEXITCODE
        }
    }
    Sync-PythonEnv -Label "venv (dev)" -PythonExe $VenvPython
}

if ($Target -eq "all" -or $Target -eq "embed") {
    Sync-PythonEnv -Label "python_embed (build)" -PythonExe $EmbedPython
    if (-not $VerifyOnly) {
        $EmbedRoot = Split-Path -Parent $EmbedPython
        $EmbedSitePackages = Join-Path $EmbedRoot "Lib\site-packages"
        if (Test-Path $EmbedSitePackages) {
            Write-Host "[INFO] Dang don __pycache__, tests/, sample_data/, .pyc/.pyo/.pdb trong python_embed..." -ForegroundColor Cyan
            Get-ChildItem -Path $EmbedSitePackages -Directory -Recurse -ErrorAction SilentlyContinue |
                Where-Object {
                    ($_.Name -in @("__pycache__", "tests", "test", "sample_data")) -and
                    ($_.FullName -notmatch '(?i)\\(_?pytest|pluggy)\\')
                } |
                Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
        }
        Get-ChildItem -Path $EmbedRoot -File -Recurse -ErrorAction SilentlyContinue |
            Where-Object { $_.Extension -in @(".pyc", ".pyo", ".pdb", ".map") } |
            Remove-Item -Force -ErrorAction SilentlyContinue
        foreach ($staleDir in @(
            (Join-Path $ProjectRoot "ai-desktop-mate\src-tauri\target\debug\python_embed"),
            (Join-Path $ProjectRoot "ai-desktop-mate\src-tauri\target\release\python_embed")
        )) {
            if (Test-Path $staleDir) {
                Write-Host "[INFO] Xoa ban sao cache cu: $staleDir" -ForegroundColor Cyan
                Remove-Item -LiteralPath $staleDir -Recurse -Force -ErrorAction SilentlyContinue
            }
        }
    }
}

Write-Host "[SUCCESS] Hoan tat dong bo thu vien Python cho kho skills." -ForegroundColor Green
