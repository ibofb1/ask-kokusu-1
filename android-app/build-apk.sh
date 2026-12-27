#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${ANDROID_SDK_ROOT:?Android SDK root}"
: "${JAVA_HOME:?JDK 17+ root}"
: "${ASK_KOKUSU_KEYSTORE:?Private signing key path}"
: "${ASK_KOKUSU_KEY_PASSWORD_FILE:?Private password file path}"
export PATH="$JAVA_HOME/bin:$PATH"
B="$PWD/android-app/build"; SDK="$ANDROID_SDK_ROOT/platforms/android-35/android.jar"; BT="$ANDROID_SDK_ROOT/build-tools/35.0.0"
mkdir -p "$B/classes" "$B/dex" android-app/res/{drawable,mipmap-mdpi,mipmap-hdpi,mipmap-xhdpi,mipmap-xxhdpi,mipmap-xxxhdpi}
python android-app/render-icon.py
"$BT/aapt2" compile --dir android-app/res -o "$B/res.zip"
"$BT/aapt2" link -I "$SDK" --manifest android-app/AndroidManifest.xml --java "$B" -o "$B/unsigned.apk" "$B/res.zip"
javac -source 8 -target 8 -bootclasspath "$SDK" -encoding UTF-8 -d "$B/classes" $(find android-app/src -name '*.java') "$B/com/askkokusu/app/R.java"
"$BT/d8" --lib "$SDK" --min-api 24 --output "$B/dex" $(find "$B/classes" -name '*.class')
(cd "$B/dex";zip -q -j "$B/unsigned.apk" classes.dex)
"$BT/zipalign" -f 4 "$B/unsigned.apk" "$B/aligned.apk"
"$BT/apksigner" sign --ks "$ASK_KOKUSU_KEYSTORE" --ks-pass "file:$ASK_KOKUSU_KEY_PASSWORD_FILE" --ks-key-alias askkokusu --out "${1:-$PWD/ask-kokusu.apk}" "$B/aligned.apk"
"$BT/apksigner" verify --verbose --print-certs "${1:-$PWD/ask-kokusu.apk}"
