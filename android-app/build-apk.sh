#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${ANDROID_SDK_ROOT:?Set Android SDK root (platforms/android-35 and build-tools/35.0.0)}"
: "${ECJ_JAR:?Set path to Eclipse ECJ 3.38.0 jar}"
: "${BROWSER_AAR:?Set path to androidx.browser:browser:1.8.0 AAR}"
: "${ASK_KOKUSU_KEYSTORE:?Set private signing keystore path}"
: "${ASK_KOKUSU_KEY_PASSWORD_FILE:?Set private password file path}"
OUTPUT="${1:-$(pwd)/ask-kokusu.apk}"
SDK="$ANDROID_SDK_ROOT/platforms/android-35/android.jar"
BT="$ANDROID_SDK_ROOT/build-tools/35.0.0"
B="$(pwd)/android-app/build"
mkdir -p "$B/classes" "$B/dex" android-app/res/{drawable,mipmap-mdpi,mipmap-hdpi,mipmap-xhdpi,mipmap-xxhdpi,mipmap-xxxhdpi}
python android-app/render-icon.py
python - "$B/customtabs-aidl.jar" "$BROWSER_AAR" <<'PY'
import sys, io
from zipfile import ZipFile
with ZipFile(sys.argv[2]) as aar, ZipFile(io.BytesIO(aar.read('classes.jar'))) as z, ZipFile(sys.argv[1],'w') as out:
    for name in z.namelist():
        if name.startswith('android/support/customtabs/ICustomTabs') and name.endswith('.class'):
            out.writestr(name,z.read(name))
PY
"$BT/aapt2" compile --dir android-app/res -o "$B/res.zip"
"$BT/aapt2" link -I "$SDK" --manifest android-app/AndroidManifest.xml --java "$B" -o "$B/unsigned.apk" "$B/res.zip"
java -jar "$ECJ_JAR" -source 8 -target 8 -bootclasspath "$SDK" -classpath "$B/customtabs-aidl.jar" -d "$B/classes" android-app/src/com/askkokusu/app/MainActivity.java "$B/com/askkokusu/app/R.java"
"$BT/d8" --lib "$SDK" --min-api 23 --output "$B/dex" $(find "$B/classes" -name '*.class') "$B/customtabs-aidl.jar"
(cd "$B/dex"; zip -q -j "$B/unsigned.apk" classes.dex)
"$BT/zipalign" -f 4 "$B/unsigned.apk" "$B/aligned.apk"
"$BT/apksigner" sign --ks "$ASK_KOKUSU_KEYSTORE" --ks-pass "file:$ASK_KOKUSU_KEY_PASSWORD_FILE" --ks-key-alias askkokusu --out "$OUTPUT" "$B/aligned.apk"
"$BT/apksigner" verify --verbose "$OUTPUT"
