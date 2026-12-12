#!/bin/sh
# Packages the game for HTML5 portals (CrazyGames, Poki, itch.io). Output: dist/past-self.zip
set -e
cd "$(dirname "$0")"
rm -rf dist && mkdir -p dist
zip -qr dist/past-self.zip index.html style.css icon.svg icon-512.png og.png manifest.webmanifest sw.js src
echo "built dist/past-self.zip ($(du -h dist/past-self.zip | cut -f1))"
