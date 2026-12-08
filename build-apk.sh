#!/bin/bash
# Local Android build for GIO Sentinel (no EAS cloud). Usage: build-apk.sh [release|debug]
# Release signing: export SENTINEL_KEYSTORE, SENTINEL_KEYSTORE_PASSWORD, SENTINEL_KEY_ALIAS, SENTINEL_KEY_PASSWORD
# (see docs/TESTING.md). The keystore lives outside the repo.
set -e
export JAVA_HOME=${JAVA_HOME:-/workspace/android-tools/jdk17} ANDROID_HOME=${ANDROID_HOME:-/workspace/android-tools/sdk}
export ANDROID_SDK_ROOT=$ANDROID_HOME PATH=$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH NODE_ENV=production
cd "$(dirname "$0")/mobile"
npx expo prebuild -p android --clean --no-install
cd android
TASK=assembleRelease; [ "${1:-release}" = debug ] && TASK=assembleDebug
./gradlew $TASK -PreactNativeArchitectures=arm64-v8a,x86_64 -Dorg.gradle.jvmargs="-Xmx3g -XX:MaxMetaspaceSize=1g" --no-daemon --max-workers=6
echo BUILD_DONE
