#!/usr/bin/env bash
# Bina DMG Mac (kod dalam mac/ + Artz-Smart-Pro.html) ke dalam mac/bin/: satu untuk cip Apple, satu untuk Intel.
# Berjalan di Linux. Perlu: node, python3, cmake, cargo, dan
#   apt-get install -y hfsprogs p7zip-full zlib1g-dev libbz2-dev liblzma-dev
# Kali pertama mengambil masa beberapa minit kerana alat tandatangan dikompil. Uji dengan: node tools/uji-mac.js
set -euo pipefail
cd "$(dirname "$0")/.."
root=$PWD cache=${ARTZ_MAC_CACHE:-$HOME/.cache/artz-mac} electron=45.8.2 packager=18.3.6 tools=fa1f1561cad074f5bd75811d3914a4d6191679e1
declare -A sha=([arm64]=4b70082b29acbb746d1a0d4f20290ca7f988f2c07a29a2082b2b3b88bac79b1e [x64]=5f24b6b10fdc4c40ca1ff4927cc4f7f29a3743f63230a4970d10c282f5b8ab2f)
version=$(grep -aom1 'name="artz-version" content="[0-9]*\.[0-9]*\.[0-9]*"' Artz-Smart-Pro.html | grep -oE '[0-9]+\.[0-9]+\.[0-9]+')
mkdir -p "$cache/zip"

if [ ! -x "$cache/bin/rcodesign" ]; then cargo install apple-codesign --version 0.29.0 --locked --root "$cache"; fi
if [ ! -x "$cache/libdmg/build/dmg/dmg" ]; then
  rm -rf "$cache/libdmg"; git clone -q https://github.com/mozilla/libdmg-hfsplus "$cache/libdmg"; git -C "$cache/libdmg" checkout -q "$tools"
  cmake -S "$cache/libdmg" -B "$cache/libdmg/build" -DCMAKE_BUILD_TYPE=Release -DCMAKE_POLICY_VERSION_MINIMUM=3.5 >/dev/null
  cmake --build "$cache/libdmg/build" >/dev/null
fi
for arch in arm64 x64; do
  zip=$cache/zip/electron-v$electron-darwin-$arch.zip
  [ -f "$zip" ] || curl -fsSL -o "$zip" "https://github.com/electron/electron/releases/download/v$electron/electron-v$electron-darwin-$arch.zip"
  echo "${sha[$arch]}  $zip" | sha256sum -c --quiet
done

work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
mkdir "$work/app"; cp mac/*.js mac/*.html "$work/app/"; cp Artz-Smart-Pro.html "$work/app/index.html"
sed "s/0\.0\.0/$version/" mac/package.json > "$work/app/package.json"
python3 - "$work/info.plist" <<'PY'
import plistlib, sys
kind = 'io.github.firdauspeace.artz-project'
plistlib.dump({
    'CFBundleDocumentTypes': [{'CFBundleTypeName': 'Projek Artz Smart Pro', 'CFBundleTypeRole': 'Editor', 'LSHandlerRank': 'Owner', 'LSItemContentTypes': [kind], 'CFBundleTypeIconFile': 'artz-file.icns'}],
    'UTExportedTypeDeclarations': [{'UTTypeIdentifier': kind, 'UTTypeDescription': 'Projek Artz Smart Pro', 'UTTypeConformsTo': ['public.data'], 'UTTypeIconFile': 'artz-file.icns', 'UTTypeTagSpecification': {'public.filename-extension': ['artz']}}],
}, open(sys.argv[1], 'wb'))
PY
npx --yes "@electron/packager@$packager" "$work/app" "Artz Smart Pro" --platform=darwin --arch=arm64,x64 --out="$work/out" \
  --electron-version="$electron" --electron-zip-dir="$cache/zip" --app-version="$version" --build-version="$version" --icon=mac/app.icns \
  --app-bundle-id=io.github.firdauspeace.artz-smart-pro --app-category-type=public.app-category.photography \
  --extend-info="$work/info.plist" --extra-resource=mac/artz-file.icns --no-prune --quiet

pack() { # $1 = arch, $2 = nama pada fail
  local out="$work/out/Artz Smart Pro-darwin-$1" app="$work/out/Artz Smart Pro-darwin-$1/Artz Smart Pro.app" disk="$work/disk-$1" img="$work/$1.img" dmg="$root/mac/bin/Artz-Smart-Pro-Mac-$2.dmg"
  # Bahasa antara muka Chromium yang tidak digunakan
  find "$app" -name '*.lproj' -type d ! -name 'en*' ! -name 'ms*' ! -name 'Base.lproj' -prune -exec rm -rf {} +
  # Lesen Electron dan Chromium wajib disertakan
  cp "$out/LICENSE" "$app/Contents/Resources/LICENSE.electron.txt"; cp "$out/LICENSES.chromium.html" "$app/Contents/Resources/"
  # Tandatangan ad-hoc: tanpanya Mac cip Apple enggan menjalankan app. Ia bukan sijil pembangun Apple.
  "$cache/bin/rcodesign" sign "$app" > "$work/sign-$1.log" 2>&1 || { cat "$work/sign-$1.log" >&2; return 1; }
  mkdir "$disk"; mv "$app" "$disk/"; cp mac/CARA-PASANG.txt "$disk/CARA PASANG.txt"
  truncate -s "$(( $(du -sm "$disk" | cut -f1) + 60 ))M" "$img"; mkfs.hfsplus -v "Artz Smart Pro" "$img" >/dev/null
  "$cache/libdmg/build/hfs/hfsplus" --symlinks clone_link "$img" addall "$disk" / >/dev/null
  "$cache/libdmg/build/hfs/hfsplus" "$img" symlink /Applications /Applications >/dev/null
  fsck.hfsplus -fn "$img" > "$work/fsck-$1.log" 2>&1 || { cat "$work/fsck-$1.log" >&2; return 1; }
  "$cache/libdmg/build/dmg/dmg" --compression lzma build "$img" "$img.dmg" >/dev/null; mv -f "$img.dmg" "$dmg"
  echo "Siap: mac/bin/$(basename "$dmg") versi $version, $(du -m "$dmg" | cut -f1) MB"
}
mkdir -p mac/bin
pack arm64 Apple-M & a=$!; pack x64 Intel & b=$!; wait $a; wait $b
