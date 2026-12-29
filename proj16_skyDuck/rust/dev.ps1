# Fast dev build & run (incremental ~2s rebuild, deps optimized, auto-syncs WebView2Loader.dll)
$debugDir = Join-Path $PSScriptRoot "target\debug"
if (-not (Test-Path (Join-Path $debugDir "WebView2Loader.dll"))) {
    $dll = Get-ChildItem -Path "$env:USERPROFILE\.cargo\registry\src" -Filter "WebView2Loader.dll" -Recurse -ErrorAction SilentlyContinue | Where-Object { $_.FullName -match 'x64' } | Select-Object -First 1
    if ($dll) {
        New-Item -ItemType Directory -Force -Path $debugDir | Out-Null
        Copy-Item $dll.FullName -Destination (Join-Path $debugDir "WebView2Loader.dll") -Force
    }
}
cargo run --offline --manifest-path "$PSScriptRoot\Cargo.toml" -- @args
