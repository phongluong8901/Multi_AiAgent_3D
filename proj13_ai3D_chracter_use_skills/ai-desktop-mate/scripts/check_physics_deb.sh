#!/usr/bin/env bash
set -euo pipefail

# Check the packaged files, not the source tree on the build machine.
deb="${1:?Expected a Debian package path}"
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
dpkg-deb --extract "$deb" "$tmp"
bin="$(find "$tmp/usr/lib" -path '*/physics_core_3d/multi_physics_core' -type f -print -quit)"
if [[ -z "$bin" || ! -x "$bin" ]]; then
  echo "[ERROR] Missing or non-executable physics simulator in $deb" >&2
  exit 1
fi
model="$(dirname "$bin")/character_microduck"
test -s "$model/config.toml"
test -s "$model/robot_groundcontact.xml"
while IFS= read -r mesh; do
  test -s "$model/assets/$mesh" || { echo "[ERROR] Missing $mesh" >&2; exit 1; }
done < <(sed -n 's/.*<mesh [^>]*file="\([^"]*\)".*/\1/p' "$model/robot_groundcontact.xml")
libs="$(ldd "$bin")"
if [[ "$libs" == *"not found"* ]]; then
  echo "$libs" >&2
  exit 1
fi
echo "[SUCCESS] Linux physics executable, shared libraries and CAD files verified"
