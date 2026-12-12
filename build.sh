#!/bin/sh
set -e
cd "$(dirname "$0")"
rm -rf dist && mkdir -p dist/stage
cp -R index.html style.css icon.svg icon-512.png og.png manifest.webmanifest sw.js src dist/stage/
sed -i.bak '/http-equiv="Content-Security-Policy"/d' dist/stage/index.html && rm dist/stage/index.html.bak
(cd dist/stage && zip -qr ../past-self.zip .)
rm -rf dist/stage
echo "built dist/past-self.zip ($(du -h dist/past-self.zip | cut -f1))"
