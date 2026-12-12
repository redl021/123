set -e
cd "$(dirname "$0")"
SDK=${ANDROID_HOME:-$HOME/android/sdk}; BT=$SDK/build-tools/34.0.0; AJ=$SDK/platforms/android-34/android.jar
rm -rf build && mkdir -p build/gen build/obj build/res build/dex
$BT/aapt2 compile --dir res -o build/res/res.zip
$BT/aapt2 link -o build/base.apk -I $AJ --manifest AndroidManifest.xml -A assets --java build/gen build/res/res.zip --auto-add-overlay
javac -encoding UTF-8 -nowarn -source 8 -target 8 -bootclasspath $AJ -cp $AJ:$BT/core-lambda-stubs.jar -d build/obj $(find src build/gen -name '*.java') 
$BT/d8 --min-api 26 --lib $AJ --output build/dex $(find build/obj -name '*.class')
cp build/base.apk build/unsigned.apk
(cd build/dex && zip -q -u ../unsigned.apk classes.dex)
$BT/zipalign -f -p 4 build/unsigned.apk build/aligned.apk
[ -f dmb.keystore ] || keytool -genkeypair -keystore dmb.keystore -storepass dmbdmb -keypass dmbdmb -alias dmb -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=DMB Timer" >/dev/null 2>&1
$BT/apksigner sign --ks dmb.keystore --ks-pass pass:dmbdmb --key-pass pass:dmbdmb --out build/dmb-timer.apk build/aligned.apk
$BT/apksigner verify build/dmb-timer.apk && ls -la build/dmb-timer.apk
