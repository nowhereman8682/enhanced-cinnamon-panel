#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-2.0-or-later
set -euo pipefail
umask 022
cd "$(dirname "$0")"
PKG=enhanced-cinnamon-panel
VER=$(python3 -c 'import json; print(json.load(open("extension/metadata.json"))["version"])')
[[ "$VER" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "Invalid release version" >&2; exit 1; }
STAGE=$(mktemp -d)
trap 'rm -rf "$STAGE"' EXIT
chmod 755 "$STAGE"
mkdir -p "$STAGE/DEBIAN" "$STAGE/usr/share/cinnamon/extensions/enhanced-panel@nowhereman8682" "$STAGE/usr/bin" "$STAGE/usr/share/doc/$PKG" packages
cat > "$STAGE/DEBIAN/control" <<CONTROL
Package: $PKG
Version: $VER
Architecture: all
Maintainer: nowhereman8682 <365760914+nowhereman8682@users.noreply.github.com>
Homepage: https://github.com/nowhereman8682/enhanced-cinnamon-panel
Depends: cinnamon (>= 6.6), python3, python3-gi
Section: x11
Priority: optional
Description: Customizable raised taskbar for Cinnamon
 Adds a separately activated taskbar above the native bottom panel.
CONTROL
install -m 644 extension/* "$STAGE/usr/share/cinnamon/extensions/enhanced-panel@nowhereman8682/"
install -m 755 bin/enhanced-cinnamon-panel "$STAGE/usr/bin/"
install -Dm644 desktop/enhanced-cinnamon-panel-settings.desktop "$STAGE/usr/share/applications/enhanced-cinnamon-panel-settings.desktop"
install -m 644 README.md INSTALL.md CHANGELOG.md DEVELOPMENT.md PROVENANCE.md MIGRATION.md PERFORMANCE.md LICENSE "$STAGE/usr/share/doc/$PKG/"
install -Dm644 po/enhanced-panel@nowhereman8682.pot "$STAGE/usr/share/doc/$PKG/po/enhanced-panel@nowhereman8682.pot"
install -Dm644 tools/migrate-settings.py "$STAGE/usr/share/doc/$PKG/tools/migrate-settings.py"
install -Dm644 extension/settings-schema.json "$STAGE/usr/share/doc/$PKG/extension/settings-schema.json"
install -m 644 packaging/copyright "$STAGE/usr/share/doc/$PKG/copyright"
install -m 644 LICENSE "$STAGE/usr/share/cinnamon/extensions/enhanced-panel@nowhereman8682/LICENSE"
dpkg-deb --root-owner-group --build "$STAGE" "packages/${PKG}_${VER}_all.deb"
