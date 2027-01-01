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
    if grep -q "${2:--F}" "$1" <<<"$screen"; then echo "sichtbar: $1"; return 0; fi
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
# Tippt auf den letzten Knopf, dessen Aufschrift ganz auf dieses Muster passt, Groß- und Kleinschreibung egal.
tap() {
  sees "$1" -iE || return 1
  local box x1 y1 x2 y2
  box=$(grep -oiE "(text|content-desc)=\"$1\"[^>]*bounds=\"[^\"]*" <<<"$screen" | tail -1 | sed 's/.*bounds="//; s/\]\[/,/; s/[][]//g')
  IFS=, read -r x1 y1 x2 y2 <<<"$box"
  echo "getippt: $1 bei $x1,$y1 bis $x2,$y2"
  adb shell input tap $(((x1 + x2) / 2)) $(((y1 + y2) / 2))
  sleep 1
}
# Schiebt die Seite bis ans Ende.
down() { for _ in 1 2; do adb shell input swipe 540 1500 540 600 400; done; sleep 1; }
# Schaltet die Demo ein und prüft es: Erst mit ihr erscheint darunter die Wahl des Zeitraffers.
demo() {
  local n
  for n in 1 2 3; do
    down # der Schalter liegt sonst hinter der unteren Leiste
    tap "Demo without a machine" || return 1
    shot "$1" "5-demo-$n"
    down
    screen=$(adb exec-out uiautomator dump /dev/tty 2>/dev/null || true)
    if grep -q "Time-lapse" <<<"$screen"; then echo "Demo läuft nach $n Versuch(en)"; return 0; fi
    echo "::warning::Demo nach Versuch $n noch aus"
    echo "$screen" > "shots/$1-5-demo-$n.xml"
  done
  echo "::error::Demo lässt sich nicht einschalten"
  return 1
}
# Titel und Text der Meldungen von Pentolino in einem Kanal: „live“ ist der laufende Status, „news“ sind Ereignisse.
notes() {
  adb shell dumpsys notification --noredact | awk -v app="pkg=$app " -v ch="channel=$1 " '
    /NotificationRecord\(/ { on = index($0, app) && index($0, ch) }
    on && /android\.(title|text)=|flags=|when=/'
}
# Wartet höchstens $3 Sekunden, bis $2 im Kanal $1 steht.
told() {
  local seen
  for _ in $(seq 1 "$3"); do
    seen=$(notes "$1")
    if grep -E "$2" <<<"$seen"; then echo "gemeldet nach $((SECONDS - began)) s"; return 0; fi
    sleep 1
  done
  echo "::error::nicht gemeldet: $2"
  adb shell dumpsys notification --noredact | grep -A25 "NotificationRecord(.*$app" || true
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
# Ohne Grafikchip stürzt der Emulator beim Zeichnen mancher Seiten ab. Die WebView zeichnet hier deshalb mit dem Prozessor.
adb shell "echo '_ --disable-gpu-rasterization' > /data/local/tmp/webview-command-line && chmod 644 /data/local/tmp/webview-command-line"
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
sees "Cook from the fridge" || ok=1
shot "$1" 3-ok-gedrueckt
adb shell input keyevent KEYCODE_DPAD_RIGHT
adb shell input keyevent KEYCODE_DPAD_DOWN
sleep 1
shot "$1" 4-weiter
# Wie ein Tipp auf einen Schnellzugriff am App-Symbol.
go() { adb shell am start -W --activity-single-top --activity-clear-top -a android.intent.action.MAIN -n "$app/.MainActivity" --es go "$1"; }
# Teilt eine Datei über den Medienspeicher, wie ein Dateimanager: erst ablegen, dann nur ihre Adresse mit Leserecht weitergeben.
send_file() {
  local id uri
  adb push "$1" "/sdcard/Download/${1##*/}"
  sleep 2
  id=$(adb shell "content query --uri content://media/external/file --projection _id --where \"_display_name='${1##*/}'\"" | sed -n 's/.*_id=\([0-9]*\).*/\1/p' | tail -1)
  [ -n "$id" ] || { echo "::error::Datei nicht im Medienspeicher"; return 1; }
  uri=content://media/external/file/$id
  adb shell "am start -W -a android.intent.action.SEND -t application/json -d $uri --eu android.intent.extra.STREAM $uri --grant-read-uri-permission -n $app/.MainActivity"
}
send() { adb shell "am start -W -a android.intent.action.SEND -t text/plain -n $app/.MainActivity --es android.intent.extra.TEXT '$1'"; }
if [ "$1" != tv ]; then
  # Kochen bei gesperrtem Handy, mit dem virtuellen Compact: Status, Betrieb und Meldung am Ende.
  # LONG=true läuft ohne Zeitraffer über 10 Minuten. So lange dauert es, bis Android und Chromium Seiten im Hintergrund bremsen.
  adb shell pm grant "$app" android.permission.BLUETOOTH_CONNECT
  adb shell pm grant "$app" android.permission.POST_NOTIFICATIONS
  tap "Settings" && tap "Device" || ok=1
  demo "$1" || ok=1
  if [ "${LONG:-}" = true ]; then tap "Time-lapse ×1" || ok=1; fi
  tap "Manual" || ok=1
  if [ "${LONG:-}" = true ]; then first=9 wait=700; tap 'Time left[^"]*' && tap "10:00" || ok=1; else first=4 wait=60; fi
  tap "Start" && tap "Press Start button \(simulator\)" || ok=1
  began=$SECONDS
  shot "$1" 5-manuell
  adb shell input keyevent KEYCODE_SLEEP
  told live "android.title=.*$first min left" 90 || ok=1
  adb shell dumpsys activity services "$app" | grep -E "CookService|isForeground|foregroundId" | tee "shots/$1-dienst.txt" || true
  grep -q "isForeground=true" "shots/$1-dienst.txt" || { echo "::error::Der Dienst läuft nicht im Vordergrund"; ok=1; }
  told news "android.text=.*Time is up" "$wait" || ok=1
  adb shell dumpsys power | grep -m1 "mWakefulness=" # muss noch Asleep oder Dozing sein
  adb shell input keyevent KEYCODE_WAKEUP
  sleep 2
  shot "$1" 6-sperrbildschirm
  adb shell wm dismiss-keyguard
  sleep 1
  adb shell cmd statusbar expand-notifications
  sleep 2
  shot "$1" 7-meldungen
  adb shell cmd statusbar collapse
  # Schnellzugriffe holen die offene App nach vorn. Startete sie neu, wäre die Demo weg und mit ihr am echten Gerät die Verbindung.
  adb shell dumpsys shortcut | sed -n "/Package: $app /,/Package: /p" > "shots/$1-schnellzugriffe.txt"
  for label in "Shopping list" "Control it yourself" "Import a recipe" "AI chef"; do
    grep -q "$label" "shots/$1-schnellzugriffe.txt" || { echo "::error::Schnellzugriff fehlt: $label"; ok=1; }
  done
  go shop
  sees "Still empty" || ok=1
  shot "$1" 8-schnellzugriff
  go manual
  sees "100 g (simulator)" || ok=1
fi
if [ "$1" = handy ]; then
  # Ein geteiltes Rezept muss ohne weiteres Zutun in der Prüfung landen (selbst erfundener Text).
  send 'Testsuppe
Zutaten
2 Portionen
300 g Kartoffeln
Zubereitung
300 g Kartoffeln in den Mixbehälter geben und 100 °C/5 Minuten/Stufe 1 garen.'
  sees "Testsuppe" || ok=1
  shot "$1" 9-geteilt
  # Eine geteilte Datei ebenso.
  sed 's/Kürbis-Ingwer-Suppe/Dateisuppe/' examples/kuerbis-ingwer-suppe.json > dateisuppe.json
  { send_file dateisuppe.json && sees "Dateisuppe"; } || ok=1
  shot "$1" 10-datei
  # Ein Link öffnet die Seite in der App.
  send 'Beispiel https://example.com/'
  sees "Take this recipe" || ok=1
  shot "$1" 11-seite
fi
adb logcat -d > "shots/$1-log.txt"
adb shell pidof "$app" || { echo "::error::App läuft nicht mehr"; ok=1; }
if crashed "shots/$1-log.txt"; then echo "::error::Absturz oder Seitenfehler"; ok=1; fi
exit "$ok"
