#!/bin/bash
set -e
export PATH=$HOME/jdk17/bin:$HOME/sdk/build-tools/34.0.0:$PATH
AJ=$HOME/sdk/platforms/android-34/android.jar
cd "$(dirname "$0")"
rm -rf out && mkdir -p out/gen out/classes out/dex
aapt2 compile --dir res -o out/res.zip
aapt2 link -o out/base.apk -I "$AJ" --manifest AndroidManifest.xml -R out/res.zip --java out/gen \
  --min-sdk-version 21 --target-sdk-version 34 --auto-add-overlay
find src out/gen -name '*.java' > out/srcs.txt
javac --release 8 -encoding UTF-8 -nowarn -cp "$AJ" -d out/classes @out/srcs.txt
d8 --lib "$AJ" --min-api 21 --output out/dex $(find out/classes -name '*.class')
cp out/base.apk out/pkg.apk
zip -q -r out/pkg.apk assets
(cd out/dex && zip -q -j ../pkg.apk classes.dex)
zipalign -f 4 out/pkg.apk out/app-aligned.apk
apksigner sign --ks /downloads/rockid-release-c387c349.jks --ks-pass env:ROCKID_KS_PASS \
  --ks-key-alias rockid --out out/RockID-web.apk out/app-aligned.apk
apksigner verify --print-certs out/RockID-web.apk | head -4
ls -lh out/RockID-web.apk
