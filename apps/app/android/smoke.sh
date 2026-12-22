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
# Wartet, bis ein Text wirklich auf dem Bildschirm steht.
sees() {
  for _ in $(seq 1 15); do
    if adb exec-out uiautomator dump /dev/tty 2>/dev/null | grep -qF "$1"; then echo "sichtbar: $1"; return 0; fi
    sleep 2
  done
  echo "::error::nicht gefunden: $1"
  return 1
}
send() { adb shell "am start -W -a android.intent.action.SEND -t text/plain -n $app/.MainActivity --es android.intent.extra.TEXT '$1'"; }
ok=0
if [ "$1" = handy ]; then
  # Ein geteiltes Rezept muss ohne weiteres Zutun in der Prüfung landen (selbst erfundener Text).
  send 'Testsuppe
Zutaten
2 Portionen
300 g Kartoffeln
Zubereitung
300 g Kartoffeln in den Mixbehälter geben und 100 °C/5 Minuten/Stufe 1 garen.'
  sees "Testsuppe" || ok=1
  shot "$1" 5-geteilt
  # Ein Link öffnet die Seite in der App.
  send 'Beispiel https://example.com/'
  sees "Take this recipe" || ok=1
  shot "$1" 6-seite
fi
adb logcat -d > "shots/$1-log.txt"
adb shell pidof "$app"
if grep -E "FATAL EXCEPTION|Uncaught|Refused to" "shots/$1-log.txt" | grep -iE "pentolino|capacitor|chromium|FATAL"; then exit 1; fi
exit "$ok"
