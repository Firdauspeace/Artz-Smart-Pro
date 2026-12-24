#!/usr/bin/env bash
# Bina Artz-Smart-Pro.exe (kod Windows dalam windows/ + Artz-Smart-Pro.html) dan tulis version.json.
# Perlu .NET SDK 8 (Ubuntu: apt-get update && apt-get install -y dotnet-sdk-8.0)
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(grep -aom1 'name="artz-version" content="[0-9]*\.[0-9]*\.[0-9]*"' Artz-Smart-Pro.html | grep -oE '[0-9]+\.[0-9]+\.[0-9]+')
sha=$(sha256sum Artz-Smart-Pro.html | cut -d' ' -f1)
if [ -f version.json ]; then
  last=$(grep -oE '[0-9]+\.[0-9]+\.[0-9]+' version.json | head -1)
  if ! grep -q "$sha" version.json && [ "$(printf '%s\n' "$last" "$version" | sort -V | tail -1)" = "$last" ]; then
    echo "GAGAL: HTML berubah tetapi versi masih $version. Naikkan artz-version dalam Artz-Smart-Pro.html." >&2; exit 1
  fi
fi
dotnet build windows -c Release -v q -nologo -clp:NoSummary -p:Version="$version" -o windows/bin/exe
cp windows/bin/exe/Artz-Smart-Pro.exe Artz-Smart-Pro.exe
printf '{"version":"%s","sha256":"%s"}\n' "$version" "$sha" > version.json
echo "Siap: Artz-Smart-Pro.exe dan version.json kini versi $version"
