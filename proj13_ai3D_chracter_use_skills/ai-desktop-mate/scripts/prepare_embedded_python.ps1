param(
  [string]$TargetDir = "$PSScriptRoot\..\src-tauri\resources\python_embed",
  [string]$PythonVersion = "3.11.9"
)

$ErrorActionPreference = "Stop"

$ResolvedTarget = [System.IO.Path]::GetFullPath($TargetDir)
$PythonExe = Join-Path $ResolvedTarget "python.exe"

if (-not (Test-Path $ResolvedTarget)) {
  New-Item -ItemType Directory -Path $ResolvedTarget -Force | Out-Null
}

if (-not (Test-Path $PythonExe)) {
  $ZipUrl = "https://www.python.org/ftp/python/$PythonVersion/python-$PythonVersion-embed-amd64.zip"
  $ZipPath = Join-Path $env:TEMP "python-$PythonVersion-embed-amd64.zip"
  Write-Host "[INFO] Downloading Python $PythonVersion Embeddable (64-bit)..."
  Invoke-WebRequest -Uri $ZipUrl -OutFile $ZipPath -UseBasicParsing
  Write-Host "[INFO] Extracting to $ResolvedTarget ..."
  Expand-Archive -Path $ZipPath -DestinationPath $ResolvedTarget -Force
  Remove-Item -Path $ZipPath -Force -ErrorAction SilentlyContinue
}

# Enable site-packages in python311._pth so installed packages work
$PthFile = Get-ChildItem -Path $ResolvedTarget -Filter "python*._pth" | Select-Object -First 1
if ($PthFile) {
  $pthContent = Get-Content -Path $PthFile.FullName -Raw
  $pthContent = $pthContent -replace '#\s*import site', 'import site'
  if ($pthContent -notmatch 'Lib\\site-packages') {
    $pthContent = $pthContent.TrimEnd() + "`r`nLib\site-packages`r`n"
  }
  Set-Content -Path $PthFile.FullName -Value $pthContent -Encoding ASCII
}

# Bootstrap pip if missing
$PipExe = Join-Path $ResolvedTarget "Scripts\pip.exe"
if (-not (Test-Path $PipExe)) {
  $GetPipUrl = "https://bootstrap.pypa.io/get-pip.py"
  $GetPipPath = Join-Path $env:TEMP "get-pip.py"
  Write-Host "[INFO] Bootstrapping pip inside embedded Python..."
  Invoke-WebRequest -Uri $GetPipUrl -OutFile $GetPipPath -UseBasicParsing
  & $PythonExe $GetPipPath --no-warn-script-location
  Remove-Item -Path $GetPipPath -Force -ErrorAction SilentlyContinue
}

# Install essential packages used across skills/ & SkillEvolver
$Packages = @(
  "mcp",
  "requests",
  "httpx",
  "beautifulsoup4",
  "openpyxl",
  "matplotlib",
  "pillow",
  "psutil",
  "pytest"
)
Write-Host "[INFO] Installing core skill packages into embedded Python..."
& $PythonExe -m pip install --no-cache-dir --no-warn-script-location @Packages

# Strip unnecessary caches/tests/debug symbols to keep NSIS installer lean
Write-Host "[INFO] Pruning __pycache__, tests/, sample_data/, .pyc/.pyo/.pdb in embedded Python..."
$SitePackages = Join-Path $ResolvedTarget "Lib\site-packages"
if (Test-Path $SitePackages) {
  Get-ChildItem -Path $SitePackages -Directory -Recurse -ErrorAction SilentlyContinue |
    Where-Object {
      ($_.Name -in @("__pycache__", "tests", "test", "sample_data")) -and
      ($_.FullName -notmatch '(?i)\\(_?pytest|pluggy)\\')
    } |
    Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
}
Get-ChildItem -Path $ResolvedTarget -File -Recurse -ErrorAction SilentlyContinue |
  Where-Object { $_.Extension -in @(".pyc", ".pyo", ".pdb", ".map") } |
  Remove-Item -Force -ErrorAction SilentlyContinue
Get-ChildItem -Path $ResolvedTarget -Directory -Recurse -Filter "__pycache__" -ErrorAction SilentlyContinue |
  Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
Write-Host "[SUCCESS] Embedded Python ready at $PythonExe"
