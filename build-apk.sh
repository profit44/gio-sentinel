#!/bin/bash
# Local Android build for GIO Sentinel (no EAS cloud). Usage: build-apk.sh [debug|release]
set -e
export JAVA_HOME=/workspace/android-tools/jdk17 ANDROID_HOME=/workspace/android-tools/sdk ANDROID_SDK_ROOT=/workspace/android-tools/sdk
export PATH=$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH
export NODE_ENV=production
cd /workspace/GIO-LONGTAIL-V2/sentinel/mobile
[ -d android ] || npx expo prebuild -p android --no-install
cd android
MODE=${1:-release}
TASK=assembleRelease; [ "$MODE" = debug ] && TASK=assembleDebug
./gradlew $TASK -PreactNativeArchitectures=arm64-v8a,x86_64 -Dorg.gradle.jvmargs="-Xmx3g -XX:MaxMetaspaceSize=1g" --no-daemon --max-workers=6
echo BUILD_DONE
