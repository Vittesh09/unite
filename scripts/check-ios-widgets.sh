#!/bin/sh
# Checks the sky the iPhone widgets work out against the app's own. Needs only Swift, on a Mac or on Linux.
# On a Mac with a simulator running, `scripts/check-ios-widgets.sh pictures <folder>` also draws every widget there, to be looked at.
set -e
cd "$(dirname "$0")/.."
W=ios/App/UniteWidgets
OUT=$(mktemp -d)
swiftc -O -parse-as-library $W/Heavens.swift $W/Finder.swift scripts/check-ios-widgets.swift -o "$OUT/check"
"$OUT/check" android/app/src/test/resources/sky.txt
[ "$1" = pictures ] || exit 0
mkdir -p "$2" "$OUT/files"
R=android/app/src/main/res
cp $R/raw/widget_*.txt $R/font/widget_*.ttf $R/drawable-nodpi/widget_*.webp $W/moon-small.webp public/sky/stars.bin "$OUT/files"
xcrun -sdk iphonesimulator swiftc -O -parse-as-library -target "$(uname -m)-apple-ios17.0-simulator" \
  $W/Heavens.swift $W/Finder.swift $W/Handover.swift $W/Look.swift $W/Stars.swift $W/Painter.swift scripts/draw-ios-widgets.swift -o "$OUT/draw"
SIMCTL_CHILD_TZ=Asia/Kolkata xcrun simctl spawn booted "$OUT/draw" "$OUT/files" "$(cd "$2" && pwd)"
