#!/usr/bin/env bash
# Startet die APK im Emulator, bedient sie mit Tasten wie auf einer Fernbedienung und macht Bilder.
set -euo pipefail
app=io.github.stevendawrell.pentolino
mkdir -p shots
shot() { adb exec-out screencap -p > "shots/$1-$2.png"; }
# Wartet, bis ein Text wirklich auf dem Bildschirm steht.
sees() {
  for _ in $(seq 1 15); do
    screen=$(adb exec-out uiautomator dump /dev/tty 2>/dev/null || true)
    if grep -qF "$1" <<<"$screen"; then echo "sichtbar: $1"; return 0; fi
    # Hängt sich eine andere App auf, ihr Fenster schließen („Close app“ ist der erste Knopf). Unser eigenes nie.
    if grep -qE "isn.{1,6}t responding" <<<"$screen" && ! grep -qE "Pentolino isn" <<<"$screen"; then
      echo "fremdes Fehlerfenster geschlossen"
      adb shell input keyevent KEYCODE_DPAD_DOWN
      adb shell input keyevent KEYCODE_DPAD_CENTER
    fi
    sleep 2
  done
  echo "::error::nicht gefunden: $1"
  return 1
}
# Ein frisches System aktualisiert zuerst Play Store und Play-Dienste und schließt dabei fremde Apps.
# Weiter geht es, wenn die Play-Dienste 60 s ohne Neustart laufen (höchstens 5 min Wartezeit).
settle() {
  local last="" now same=0
  for _ in $(seq 1 60); do
    now=$(adb shell pidof com.google.android.gms.persistent || true)
    if [ -n "$now" ] && [ "$now" = "$last" ]; then same=$((same + 1)); else same=0; fi
    if [ "$same" -ge 12 ]; then echo "System ist zur Ruhe gekommen"; return 0; fi
    last=$now
    sleep 5
  done
  echo "::warning::Play-Dienste kommen nicht zur Ruhe"
}
# Nur Abstürze der eigenen App und Fehler ihrer Seite zählen, nicht die des Prüfwerkzeugs uiautomator.
crashed() {
  grep -E "AndroidRuntime: Process: $app|ANR in $app" "$1" && return 0
  grep -E "Uncaught|Refused to" "$1" | grep -iE "pentolino|capacitor|chromium"
}
ok=0
# Hängt sich im Emulator eine andere App auf, soll ihr Fehlerfenster nicht über Pentolino liegen.
adb shell settings put global hide_error_dialogs 1
adb install -r pentolino.apk
if [ "$1" = tv ]; then
  # Der Einrichtungsassistent eines frischen Fernsehers würde sich sonst davorlegen.
  adb shell settings put global device_provisioned 1
  adb shell settings put secure user_setup_complete 1
  adb shell settings put secure tv_user_setup_complete 1
  category=android.intent.category.LEANBACK_LAUNCHER
else
  category=android.intent.category.LAUNCHER
fi
settle
adb logcat -c
adb shell am start -W -a android.intent.action.MAIN -c "$category" -n "$app/.MainActivity"
sees "Continue without a machine" || ok=1
shot "$1" 1-start
adb shell input keyevent KEYCODE_DPAD_DOWN
sleep 1
shot "$1" 2-fokus-unten
adb shell input keyevent KEYCODE_DPAD_CENTER
sees "What are we cooking?" || ok=1
shot "$1" 3-ok-gedrueckt
adb shell input keyevent KEYCODE_DPAD_RIGHT
adb shell input keyevent KEYCODE_DPAD_DOWN
sleep 1
shot "$1" 4-weiter
send() { adb shell "am start -W -a android.intent.action.SEND -t text/plain -n $app/.MainActivity --es android.intent.extra.TEXT '$1'"; }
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
adb shell pidof "$app" || { echo "::error::App läuft nicht mehr"; ok=1; }
if crashed "shots/$1-log.txt"; then echo "::error::Absturz oder Seitenfehler"; ok=1; fi
exit "$ok"
