#!/usr/bin/env bash
# Masukkan Artz-Smart-Pro.html ke dalam Artz-Smart-Pro.exe dan kemas kini version.json.
# Perlu .NET SDK 8 (Ubuntu: apt-get update && apt-get install -y dotnet-sdk-8.0)
set -euo pipefail
cd "$(dirname "$0")/.."
dotnet run --project tools/bina-exe -- Artz-Smart-Pro.exe Artz-Smart-Pro.html version.json
