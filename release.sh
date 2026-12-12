#!/bin/bash
# Builds an Apple silicon (arm64) BeSide.app and packages it as
# dist/BeSide-<version>.dmg with an Applications shortcut for drag-to-install.
set -euo pipefail
cd "$(dirname "$0")"

ARCHS="arm64" ./build.sh

VERSION=$(/usr/libexec/PlistBuddy -c 'Print CFBundleShortVersionString' Info.plist)
DMG="dist/BeSide-$VERSION.dmg"
STAGE=build/dmg

rm -rf "$STAGE" "$DMG"
mkdir -p "$STAGE" dist
ditto build/BeSide.app "$STAGE/BeSide.app"
ln -s /Applications "$STAGE/Applications"

hdiutil create -volname "BeSide $VERSION" -srcfolder "$STAGE" -fs HFS+ -format UDZO -imagekey zlib-level=9 -ov "$DMG" >/dev/null
codesign --force --sign - "$DMG"
rm -rf "$STAGE"

echo "✓ $DMG ($(du -h "$DMG" | cut -f1))"
lipo -archs build/BeSide.app/Contents/MacOS/BeSide
shasum -a 256 "$DMG"
