#!/bin/bash
# Builds build/BeSide.app (ad-hoc signed). Needs Xcode Command Line Tools.
set -euo pipefail
cd "$(dirname "$0")"
APP="build/BeSide.app"
rm -rf build
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources" build/AppIcon.iconset

echo "→ icon"
swiftc -swift-version 5 -o build/make_icon make_icon.swift
build/make_icon build/icon_1024.png
for s in 16 32 128 256 512; do
  sips -z $s $s build/icon_1024.png --out "build/AppIcon.iconset/icon_${s}x${s}.png" >/dev/null
  d=$((s * 2))
  sips -z $d $d build/icon_1024.png --out "build/AppIcon.iconset/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns build/AppIcon.iconset -o "$APP/Contents/Resources/AppIcon.icns"

echo "→ compile"
# ARCHS lists the CPU architectures to build (default: this Mac's). release.sh uses arm64.
ARCHS="${ARCHS:-$(uname -m)}"
BINS=()
for a in $ARCHS; do
  swiftc -O -swift-version 5 -target "$a-apple-macos13.0" main.swift files.swift refs.swift notify.swift -o "build/BeSide-$a"
  BINS+=("build/BeSide-$a")
done
lipo -create "${BINS[@]}" -output "$APP/Contents/MacOS/BeSide"
rm -f "${BINS[@]}"
cp Info.plist "$APP/Contents/Info.plist"
cp -R web "$APP/Contents/Resources/web"
codesign --force --sign - "$APP"
echo "✓ built $APP"
