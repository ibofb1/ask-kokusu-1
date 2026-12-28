#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${ANDROID_SDK_ROOT:?Android SDK root}"
: "${JAVA_HOME:?JDK 17+ root}"
: "${ASK_KOKUSU_KEYSTORE:?Private signing key path}"
: "${ASK_KOKUSU_KEY_PASSWORD_FILE:?Private password file path}"
GRADLE="${GRADLE:-gradle}"
export PATH="$JAVA_HOME/bin:$PATH"
B="$PWD/android-app/build"
BT="$ANDROID_SDK_ROOT/build-tools/35.0.0"
mkdir -p "$B" android-app/res/{drawable,mipmap-mdpi,mipmap-hdpi,mipmap-xhdpi,mipmap-xxhdpi,mipmap-xxxhdpi}
python android-app/render-icon.py
"$GRADLE" -p android-app assembleRelease --no-daemon
shopt -s nullglob
unsigned=("$B"/outputs/apk/release/*-unsigned.apk)
[[ "${#unsigned[@]}" == 1 ]] || { echo "Expected exactly one unsigned release APK" >&2; exit 1; }
"$BT/zipalign" -f 4 "${unsigned[0]}" "$B/aligned.apk"
"$BT/apksigner" sign --ks "$ASK_KOKUSU_KEYSTORE" --ks-pass "file:$ASK_KOKUSU_KEY_PASSWORD_FILE" --ks-key-alias askkokusu --out "${1:-$PWD/ask-kokusu.apk}" "$B/aligned.apk"
"$BT/apksigner" verify --verbose --print-certs "${1:-$PWD/ask-kokusu.apk}"
