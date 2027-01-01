# Architektur

```
apps/app ──► @pentolino/cook ──► @pentolino/device (DeviceLink)
   │              │                 ├─ SimLink      (Simulator, nur Demo und Tests)
   │              │                 ├─ NoLink       (noch nicht verbunden)
   │              │                 ├─ BleLink      (Bluetooth, direkt zum Gerät)
   │              │                 └─ WlanLink     (lokaler Server)
   │              └──► @pentolino/recipe (Format, Prüfung, Umrechnung, KI-Auftrag)
   └──► @pentolino/i18n (Texte, Zahlen, Einheiten)
```

## Grundsätze

- **Offline zuerst.** Rezepte und Einstellungen liegen im `localStorage`, der Service Worker hält die App vor. Netz braucht nur die KI-App des Nutzers.
- **Keine Lidl-Cloud, kein Lidl-Konto.** Pentolino spricht nur direkt mit dem eigenen Gerät.
- **Eine Wahrheit für Grenzen.** `LIMITS` in `packages/recipe/src/limits.ts` speist Prüfung, Simulator, KI-Auftrag und UI.
- **Das Gerät ist der Takt.** Die Koch-Engine hat keine eigenen Timer. Sie reagiert nur auf Statusmeldungen (`clockS`) des Geräts. Dadurch läuft sie im Simulator mit Zeitraffer genauso wie am echten Gerät.

## Koch-Engine (`@pentolino/cook`)

`CookSession` führt durch ein Rezept. Jeder Schritt hat Phasen:

`filling → settling → ready → (armed) → running → done → (nächster Schritt) … → finished`

- **Abwiegen:** `weighWindow()` legt fest, was als getroffen gilt: nach unten 2 % (mindestens 2 g, bei winzigen Mengen weniger), nach oben die eingestellte Toleranz (Standard 10 %, mindestens 2 g).
  - Die Waage muss erst 3 s ruhig stehen. Danach geht es von selbst weiter, oder nach „Weiter“, wenn die Automatik aus ist.
  - Liegt zu viel darauf, bleibt die App im Schritt (Phase `over`), warnt per Ansage, nach jeder Änderung der Menge neu, und wartet. Wer etwas herausnimmt, kommt von selbst weiter; „Trotzdem weiter“ bestätigt.
  - Wird etwas herausgenommen (ab 3 g), gilt das als gewollt: Steht die Waage 1,5 s ruhig, zählt der Schritt ab dem jetzigen Gewicht neu von 0. Mehr als 200 g unter leer heißt: Der Topf fehlt.
  - Toleranz und Automatik stehen unter *Einstellungen → Allgemein* und wirken sofort, auch mitten im Rezept.
- **Zurück:** `back()` hält ein laufendes Gerät zuerst an und geht einen Schritt zurück. Kommt der Stopp nicht an, bleibt die App im Schritt.
  - Je Wiegeschritt merkt sich die Engine, was darin eingefüllt wurde. Zurück und wieder vor zählt also richtig weiter, auch der Faktor der Hauptzutat.
  - Danach startet oder wechselt nichts von selbst, bis der Nutzer „Weiter“ oder „Start“ tippt oder noch etwas fehlt und eingefüllt wird.
- **Automatik:** gilt für das Wiegen, das Programmende und das Übertragen der Werte. Schalter beim Kochen und in den Einstellungen.
- **Werte übertragen:** Ist der Deckel 1 s zu und fehlt nichts mehr, gehen die Werte von selbst ans Gerät (`watchReady()`), und der Schritt wartet in `armed` auf die Taste am Gerät.
  - Nur bei Verbindungen, die auf diese Taste warten (`DeviceLink.startsByKey`). Liefe das Gerät sofort los, startet weiter nur ein Tipp.
  - Einmal je Schritt, und noch einmal nach jedem Schließen des Deckels. Nie nach STOPP, „Zurück“, einer Ablehnung oder dem Fortsetzen nach einem Abbruch.
  - Was noch einzusetzen ist, sagt `beforeMachine()`. Der Deckel muss dafür in diesem Schritt ab gewesen sein, für den Messbecher bleiben danach 5 s. Blieb der Deckel zu, wartet die App auf „Start“: Sonst ließe sich heiße Suppe ohne Messbecher pürieren.
  - Wer währenddessen überspringt, zurückgeht, stoppt oder das Rezept beendet, hebt den Start auf, und die Taste am Gerät blinkt nicht weiter.
- **Anpassen:** weicht die Hauptzutat um mehr als 5 % ab, entsteht ein Faktor für alle folgenden Zutaten.
- **Einkochen:** stoppt über ein gleitendes Mittel der Waage bei `target_g`. Ist schon zu wenig drin, wird mit Wasser aufgefüllt.
- **Würzen:** Prozent vom tatsächlichen Inhalt, verschoben um die Salz-Vorliebe.
- **Sicherheit:** Deckel offen hält an, NOT-STOPP stoppt sofort, Befehle außerhalb der Grenzen begrenzt oder verweigert das Gerät.

## Verbindung

- **Eine Prüfstelle:** `checkCommand()` in `packages/device/src/command.ts` entscheidet, ob ein Befehl ans Gerät darf. Simulator und Server nutzen dieselbe Funktion. Ein abgelehnter Befehl ändert nichts.
- **`DeviceLink.send()` wirft nie.** Auch ein Verbindungsfehler ist ein Ergebnis (`not_connected`, `timeout`). Die App zeigt jede Ablehnung an. Kommt STOPP oder Pause nicht an, bleibt die Anzeige auf „läuft“ und die App warnt.
- **`BleLink`** spricht das Protokoll des Compact über `BlePort`; im Browser steckt dahinter Web Bluetooth (`apps/app/src/bluetooth.ts`).
  - Ein Start überträgt nur die Werte (`confirm: true`). Die Koch-Engine wartet in der Phase `armed`, bis das Gerät „läuft“ meldet.
  - Jeder Befehl wartet auf die Quittung des Geräts. Stopp wird ohne Quittung einmal wiederholt.
  - Werte außerhalb der Gerätegrenzen (`maxSpeed()`) werden vor dem Senden begrenzt. Störungscodes werden zu `DeviceStatus.error`.
- **`WlanLink`** hält höchstens einen Kanal, ignoriert Nachzügler alter Kanäle, verbindet mit wachsender Wartezeit und Zufallsanteil neu und erkennt eine tote Leitung nach 15 s ohne Nachricht.
- **Server:** nur mit Schlüssel, standardmäßig nur auf diesem Rechner erreichbar. Warum, steht in [`packages/server/README.md`](../packages/server/README.md).
- **App-Auslieferung:** strenge Content-Security-Policy; der Service Worker lädt beim ersten Öffnen alle Dateien (`apps/app/offline.ts`).

## Web-App

[pentolino.pages.dev](https://pentolino.pages.dev/) ist dieselbe App wie `pentolino.html`, nur installierbar. Das Manifest steht in `apps/app/public`, der Service Worker in `apps/app/sw.js`, die Gegenseite in `apps/app/src/pwa.ts`.

- **Offline:** Der Service Worker lädt alle Dateien einer Version auf einmal und liefert nur daraus. Passt die Startseite nicht zu den Programmdateien, etwa mitten in einer Veröffentlichung, übernimmt er die Version nicht und versucht es später wieder.
- **Neue Version:** wird beim Start und beim Zurückkehren gesucht, höchstens einmal pro Stunde. Neu geladen wird nur, wenn die App verdeckt ist, kein Gerät verbunden ist und nichts offen ist. Sonst gilt sie ab dem nächsten Start.
- **Schnellzugriffe:** `SHORTCUTS` in `links.ts` nennt sie für Android-App und Web-App, `goto.ts` öffnet das Ziel. Ein Test hält das Manifest gleich.
- **Start bei offener App:** Schnellzugriffe (`?go=`) und „Teilen“ (`POST ./share`) fängt der Service Worker ab. Läuft Pentolino schon als App, bekommt sie nur eine Nachricht, und die Antwort 204 lässt die Seite stehen. Neu laden würde das Kochen und die Bluetooth-Verbindung beenden.
- **Teilen:** Text, JSON, Markdown und HTML kommen in den Import, eine Sicherung öffnet sich zum Laden. Ein bloßer Link reicht nicht, denn eine Webseite darf keine andere lesen; das kann nur die Android-App.
- **Speicher:** Die App bittet den Browser, die Daten auch bei wenig Platz zu behalten. Safari löscht Daten von Webseiten nach sieben Tagen ohne Besuch, bei Apps auf dem Home-Bildschirm nicht.

| | Android (Chrome) | iPhone, iPad |
|---|---|---|
| Installieren | Knopf in der App | von Hand über „Teilen“ |
| Offline, eigenes Startbild, Bildschirm bleibt an | ja | ja |
| Bluetooth | ja | nein |
| Teilen an Pentolino, Schnellzugriffe, Vibrieren | ja | nein |
| Meldungen und Zahl am Symbol | Meldungen ja, Zahl je nach Startbildschirm | nur installiert, ab iOS 16.4 |
| Läuft bei gesperrtem Handy weiter | nein | nein |

Die Tabelle folgt den Angaben der Browser-Hersteller. Geprüft ist die Web-App unter pentolino.pages.dev in Chrome am PC, auch mit nachgebildetem Teilen-Menü. Auf einem echten Handy ist sie noch nicht geprüft.

**Veröffentlichen:** Ein Tag `vX.Y.Z` baut HTML-Datei, APK und Web-App aus demselben Stand. `.github/workflows/web.yml` legt die Web-App dabei auf GitHub Pages und nimmt nur ein Release an, keinen Zwischenstand. `pentolino.pages.dev` ist ein kleiner Worker bei Cloudflare Pages (`apps/app/cloudflare/_worker.js`), der diese Dateien durchreicht und Sicherheitskopfzeilen ergänzt. Er muss nur neu hochgeladen werden, wenn er sich selbst ändert.

## Rezepte suchen und bearbeiten

- **Suche:** `findRecipes()` in `packages/recipe/src/search.ts` sucht in Titel und Zutaten, ohne Umlaute und Akzente zu unterscheiden. Ähnlich Geschriebenes kommt nur, wenn nichts genau passt.
- **Editor:** Die Umwandlung liegt als reine Funktionen in `packages/recipe/src/edit.ts`, `screens/Editor.tsx` zeigt nur an. Bei jeder Eingabe läuft `validateRecipe()`, und der Pfad jeder Meldung bestimmt das Feld, an dem sie steht. Mit Fehlern lässt sich nichts speichern, in der Bibliothek stehen also weiter nur Rezepte, die durch die Prüfung kamen.
- **Entwurf:** Ungespeichertes liegt unter `pentolino.draft` und übersteht einen Neustart.
- **Eigene Fassung:** Von Hand geänderte Rezepte tragen `edited`. Ein erneuter Import derselben Seite überschreibt sie nicht, sondern legt die neue Fassung daneben.

## Android-App

Dieselbe App in Capacitor (`apps/app/android`). Beim Bau mit `--mode android` ersetzen die Bausteine in `apps/app/src/native`, was ein WebView nicht kann.

- **Teilen:** `PentolinoPlugin.java` nimmt Text, Links und Dateien an, auch mehrere auf einmal und jeweils bis 10 MB. Die Dateiarten sind dieselben wie bei der Web-App.
- **Schnellzugriffe:** Die App legt sie beim Start in ihrer Sprache an. Feste aus dem Manifest würden Pentolino neu starten und damit Kochen und Bluetooth beenden.

## Im Hintergrund

`Watch` (`apps/app/src/live.ts`) verfolgt Koch-Engine und Gerätestatus und entscheidet, was als Status dasteht und was gemeldet wird. Wie es angezeigt wird, steckt in `notify.ts`: einmal für Browser, einmal unter `native/` für Android.

`resume.ts` hält den Stand des laufenden Rezepts (`CookSession.progress()`), damit es nach einem Abbruch der App weitergeht. `CookSession.resume()` schickt dabei nur Tara und nie einen Start. Ein Stand aus der Demo endet, sobald ein echtes Gerät verbunden ist (`outdated`): Das Rezept bleibt ausgewählt und beginnt von vorn, denn im echten Topf ist noch nichts. `cues.ts` entscheidet, wann ein Ton kommt, `sounds.ts` spielt ihn: Hat das System schon geklingelt, bleibt Pentolino still, und die Ansage wartet den Ton ab. Küchentimer (`timers.ts`) speichern den Zeitpunkt, nicht die Restzeit.

`scene.ts` entscheidet, welcher Handgriff ansteht, `stage-gl.ts` zeigt ihn in 3D. Es gibt nur eine Bühne für alle Bilder, sie wandert von Ansicht zu Ansicht. `stage.ts` lädt sie erst, wenn ein Rezept offen ist, und zeichnet nur, solange sich etwas bewegt, höchstens 30-mal je Sekunde. Beginnt ein Handgriff von vorn, blendet sie das letzte Bild in 350 ms über. Fehlt schnelles WebGL, zeichnet nur der Prozessor oder verliert das Gerät die Grafik dreimal, bleibt es bei Standbildern und dem gezeichneten Topf.

`gear.ts` in `packages/recipe` liest aus den Schritten, welches Zubehör gerade im Topf steckt (`setupBefore`), und stellt das Einsetzen vor das Einwiegen (`withGear`). Ein Handgriff erscheint nur, wenn sich daran etwas ändert.

`needsSteamer()` erkennt am Platz der Zutat (`where: steamer`) oder am Text, ob ein Rezept den Dampfgaraufsatz braucht. Er liegt dem Gerät nicht bei, der Kocheinsatz schon.

- **Status:** Schritt, Restzeit und Fortschritt. Neu gesendet wird nur, wenn sich etwas ändert, spätestens alle 2 Minuten. Nach 30 Minuten ohne laufendes Gerät und ohne neuen Schritt endet der Status, damit der Akku hält.
- **Meldungen:** jede Ansage, dazu Störungen, eine seit 15 s verlorene Verbindung und das Ende der Zeit bei *Manuell*. Sie erscheinen nur, wenn die App nicht zu sehen ist. Was kurz nacheinander passiert, steht in einer Meldung. Gesprochen wird nach dem Meldungston.
- **Android:** `LivePlugin` zeigt die Restzeit an, als Live-Aktualisierung mit laufender Uhr, wo Android sie anbietet (ab 16), sonst als Minutenzahl im Symbol der Statusleiste. `CookService` ist ein Vordergrunddienst vom Typ `connectedDevice`. Er und eine Wachsperre laufen nur, solange der Status steht.
- **Ansagen unter Android:** `SpeechPlugin` nutzt die Stimme des Systems. Die ist eine eigene App, und Android 17 schränkt Ton aus dem Hintergrund ein. Deshalb schreibt sie den Satz nur in eine Datei, und Pentolino spielt ihn selbst ab.
- **`LiveWebView`:** Chromium bremst verdeckte Seiten, und nach etwa 5 Minuten kommen dort keine Bluetooth-Meldungen mehr an. Solange der Status steht, gilt die Seite deshalb weiter als sichtbar. `document.hidden` bleibt dann `false`; ob die App zu sehen ist, weiß nur `LivePlugin`.
- **Browser:** Meldungen kommen über den Service Worker, bei `pentolino.html` als Datei direkt. Zeitgeber laufen in verdeckten Tabs nur noch einmal pro Minute, deshalb fragt `BleLink` die Waage auch im Takt der Gerätemeldungen ab. Sperrt sich das Handy, hält das System den Browser an.

## Waage und Deckel (`packages/device/src/lid.ts`)

Der Deckel liegt mit auf der Waage. `LidScale` rechnet ihn heraus, für das echte Gerät und den Simulator gleich. `scaleG` ist deshalb überall der Inhalt ohne Deckel und Messbecher.

- Das Gewicht des Deckels muss niemand eingeben. Ist er drauf und das Gewicht fällt um mindestens 100 g, war es der Deckel, denn sonst kann nichts heraus. Meldet das Gerät „zu“, war der letzte Sprung nach oben der Deckel.
- Fällt es mit Deckel um weniger, war es der Messbecher. Kommt genau dieses Gewicht wieder dazu, ist er wieder drin.
- Fällt es um mehr als 1200 g, fehlt der Topf. Kam vorher ein schwererer Dampfgaraufsatz drauf, liegt die Grenze entsprechend höher.
- Grenze: Eine Zutat, die auf 4 g genau so viel wiegt wie der herausgenommene Messbecher und auf einmal durch die Öffnung kommt, gilt als Messbecher.
- Am echten Gerät noch zu prüfen: wie schnell der Deckelschalter gemeldet wird und wie schwer Deckel, Messbecher und Topf sind.

## Simulator (`@pentolino/device`)

Mit `keys: true` wartet er wie das Gerät auf Start- und Turbo-Taste. So läuft er in der App, Tests und Server starten sofort.

Ein kleines physikalisches Modell des Compact mit diesen Werten:

- 1100 W, davon 85 % im Topf; Wärmekapazität Inhalt 3,9 J/gK, Topf 320 J/K; Verlust 2,4 W/K.
- Sieden bei 99,5 °C mit 2260 J/g Verdampfung. Mit Messbecher entweicht nur ein Viertel des Dampfs.
- Dampfgaren zählt erst herunter, wenn das Wasser kocht. Das echte Gerät wartet länger: Die Anleitung der Édition Plus nennt feste 10 Minuten Aufheizzeit, in der die Zeit steht.
- Rauschen der Waage beim Rühren, Deckelschalter. Der Deckel wiegt 400 g. Das ist geschätzt, der echte ist noch nicht gewogen.

Damit lassen sich die Koch-Engine und die UI ohne Gerät ehrlich testen.

### Demo-Modus

Die App startet ohne Verbindung (`NoLink`): Rezepte, Import und KI-Auftrag gehen, gekocht wird erst nach dem Verbinden. „Los geht’s“ öffnet dafür gleich die Geräteauswahl. Den Simulator gibt es nur als Demo unter *Einstellungen → Gerät* oder mit `?demo` in der Adresse. Er wird nicht gespeichert, damit niemand versehentlich virtuell kocht. Die Kopfzeile zeigt in der Demo „Simulator“.

## Gerätedaten

`DeviceLink.info` liefert Name, Modell, Firmware- und Hardware-Version, sobald eine Verbindung steht. Die App zeigt sie unter *Einstellungen → Gerät*. Einen eigenen Namen speichert nur Pentolino; am Gerät ändert sich nichts.

Am Gerät beobachtet:

- Das Gerät meldet sich als **„MCCompact“ plus eine gerätespezifische Kennung**. Danach filtert die Bluetooth-Suche.
- Es zeigt eine Firmware-Version im Format `v2.1.04` und eine Hardware-Version im Format `v2158`.
- Seine WLAN-Zugangsdaten bekommt es per Bluetooth.

„WLAN ändern oder entfernen“ schickt Name und Passwort per Bluetooth ans Gerät und speichert beides nicht. Zum Kochen per Bluetooth braucht das Gerät kein WLAN.

## Fehlende Freigaben (Bluetooth, WLAN)

Fehlt eine Freigabe, die die Verbindung wirklich braucht, deckt ein großer Hinweis die ganze App ab. Er sagt in wenigen Schritten, wie man das Problem behebt. Geprüft wird erst beim Verbinden. „Ohne Gerät weiter“ schließt den Hinweis, Rezepte bleiben immer erreichbar.

| Problem | Erkannt durch | Lösungsschritte |
|---|---|---|
| `unsupported` | kein `navigator.bluetooth` (Firefox, Safari, alle Browser auf iPhone/iPad) | in Chrome oder Edge öffnen, Link kopieren; auf iPhone/iPad ein anderes Gerät oder den Browser Bluefy nehmen |
| `insecure` | kein `isSecureContext` | über https oder die installierte App öffnen |
| `off` | `bluetooth.getAvailability()` ist `false`, oder beim Koppeln „adapter not available“ | Bluetooth einschalten; auf Android zusätzlich die Browser-Freigabe „Geräte in der Nähe“ prüfen |
| `denied` | Permissions-API `denied`, oder beim Koppeln `NotAllowedError`/`SecurityError` | Website-Berechtigung erlauben; auf Android „Geräte in der Nähe“ für Browser oder App zulassen |
| `lanDenied` | Permissions-API `local-network-access` ist `denied` (nur für die WLAN-Brücke) | Zugriff aufs lokale Netzwerk erlauben |

- **Die Logik** steht in `packages/device/src/access.ts` und hat Tests. Was sich nicht feststellen lässt, gilt nie als Problem. Die App wird also nie grundlos gesperrt.
- **Erneut geprüft wird** beim Zurückkehren in die App, wenn Bluetooth an- oder ausgeht, und über den Knopf „Erneut prüfen“.
- **Abbrechen der Geräteauswahl** ist kein Problem und zeigt keinen Hinweis.
- **Ansicht beim Entwickeln:** `npm run dev`, dann `?access=denied&platform=android` (oder `unsupported`, `insecure`, `off`, `lanDenied`; `ios`, `desktop`). Im fertigen Build ist das abgeschaltet.

## Bedienung ohne Scrollen

- **Kompakt-Modus** (Breite ≤ 760 px oder Höhe ≤ 560 px, also auch Google TV): Längere Bildschirme werden zu Unterreitern (`Seg`), zum Beispiel KI-Koch „1 · Wünschen / 2 · Antwort“. Bei *Manuell* wählt man per Anzeige, welche Einstellung sichtbar ist.
- **Dock:** Der Hauptknopf eines Bildschirms klebt unten (`.dock`, `position: sticky`) und scrollt nie weg.
- **Messung:** Ein Playwright-Skript misst für Handy (412 × 892 und 360 × 740), Querformat (915 × 412) und Tablet, wie weit jeder Bildschirm scrollt und welche Knöpfe außer Sicht liegen.
