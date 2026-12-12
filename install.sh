#!/bin/bash
# Builds, installs to ~/Applications and launches BeSide.
# On first install it carries over the Telegram login, settings and data from the
# older Slidepanel (and Teleslide) builds, then removes those old apps.
set -euo pipefail
cd "$(dirname "$0")"
./build.sh

NEW=com.beaburgonio.beside
pkill -x Teleslide 2>/dev/null || true
pkill -x Slidepanel 2>/dev/null || true
pkill -x BeSide 2>/dev/null || true
sleep 0.7

# Newest old build first: whichever exists is copied once, and never over BeSide's own data.
for OLD in com.beaburgonio.slidepanel com.beaburgonio.teleslide; do
  for base in "$HOME/Library/WebKit" "$HOME/Library/HTTPStorages"; do
    if [ -e "$base/$OLD" ] && [ ! -e "$base/$NEW" ]; then cp -R "$base/$OLD" "$base/$NEW"; fi
    if [ -e "$base/$OLD.binarycookies" ] && [ ! -e "$base/$NEW.binarycookies" ]; then cp "$base/$OLD.binarycookies" "$base/$NEW.binarycookies"; fi
  done
  if defaults read "$OLD" >/dev/null 2>&1 && ! defaults read "$NEW" >/dev/null 2>&1; then
    defaults export "$OLD" - | defaults import "$NEW" -
  fi
done

# Notes, clipboard, calculator data, attachments and backups.
AS="$HOME/Library/Application Support"
if [ -d "$AS/Slidepanel" ] && [ ! -e "$AS/BeSide" ]; then cp -R "$AS/Slidepanel" "$AS/BeSide"; fi

rm -rf "$HOME/Applications/Teleslide.app" "$HOME/Applications/Slidepanel.app"
mkdir -p "$HOME/Applications"
rm -rf "$HOME/Applications/BeSide.app"
ditto build/BeSide.app "$HOME/Applications/BeSide.app"
open "$HOME/Applications/BeSide.app"
echo "✓ installed to ~/Applications/BeSide.app"
