#!/usr/bin/env bash
# Startet die APK im Emulator, bedient sie mit Tasten wie auf einer Fernbedienung und macht Bilder.
set -euo pipefail
app=io.github.stevendawrell.pentolino
mkdir -p shots
shot() { adb exec-out screencap -p > "shots/$1-$2.png"; }
adb install -r pentolino.apk
adb logcat -c
if [ "$1" = tv ]; then category=android.intent.category.LEANBACK_LAUNCHER; else category=android.intent.category.LAUNCHER; fi
adb shell monkey -p "$app" -c "$category" 1
sleep 20
shot "$1" 1-start
adb shell input keyevent KEYCODE_DPAD_DOWN
sleep 1
shot "$1" 2-fokus-unten
adb shell input keyevent KEYCODE_DPAD_CENTER
sleep 3
shot "$1" 3-ok-gedrueckt
adb shell input keyevent KEYCODE_DPAD_RIGHT
adb shell input keyevent KEYCODE_DPAD_DOWN
sleep 1
shot "$1" 4-weiter
adb logcat -d > "shots/$1-log.txt"
adb shell pidof "$app"
if grep -E "FATAL EXCEPTION|Uncaught|Refused to" "shots/$1-log.txt" | grep -iE "pentolino|capacitor|chromium|FATAL"; then exit 1; fi
