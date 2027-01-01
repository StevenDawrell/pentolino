# Changelog

Format nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), Versionen nach [SemVer](https://semver.org/lang/de/).

## [0.11.2] - 2027-01-02

### Behoben

- **Verbindungs-Dialog am PC ohne Bild:** War das Fenster niedriger als 740 Pixel, fehlte die Nahaufnahme der Menü-Taste. Jetzt steht sie im breiten Fenster groß neben den Schritten und auf kleinen oder quer gehaltenen Handys klein in der Zeile.

## [0.11.1] - 2027-01-01

### Geändert

- **Ein Tipp weniger vor jedem Programm:** Sobald der Deckel zu ist, schickt Pentolino die Werte von selbst an den Compact. Du drückst nur noch die blinkende Start-Taste am Gerät, ohne diesen Druck läuft nichts. Nach erneutem Öffnen und Schließen des Deckels gehen die Werte noch einmal hinaus.
  - Selbst tippen musst du weiterhin nach STOPP, nach „Zurück“, nach dem Fortsetzen eines unterbrochenen Rezepts und wenn „Automatisch weiter“ aus ist.
  - Ist vor einem Programm noch der Messbecher oder Zubehör dran und der Deckel war seit dem letzten Programm zu, wartet Pentolino ebenfalls auf „Start“.
- Solange der Compact auf seine Taste wartet, tritt der Knopf „Noch einmal senden“ zurück.

### Behoben

- Wer genau beim Senden der Werte übersprang, zurückging oder auf STOPP tippte, konnte am Gerät eine blinkende Start-Taste für das alte Programm hinterlassen. Auch beim Beenden eines Rezepts nimmt Pentolino sie jetzt zurück.
- In der Nahaufnahme der Tasten endete der Schatten rechts an einer sichtbaren Kante.

## [0.11.0] - 2027-01-01

### Neu

- **Welche Taste am Gerät?** Wartet der Compact auf einen Tastendruck, zeigt eine Nahaufnahme, welche Taste es ist: Start, Turbo und Stufe, beim Kochen und in „Manuell“. Der Verbindungs-Dialog zeigt die Menü-Taste.
- Bilder auch für Messbecher aufsetzen sowie Kocheinsatz, Dampfgaraufsatz und Rühraufsatz herausnehmen oder abnehmen.

### Geändert

- **Rezepte für den Compact behalten ihre Mengen:** Jede Portionsgröße der Rezeptseite gilt so, wie sie dort steht, auch wenn der Topf damit etwas voller wird als in der Anleitung. Die Übersicht sagt es dann dazu. Heruntergerechnet werden nur Rezepte für größere Geräte. Gespeicherte Rezepte dafür einmal neu laden (↻) oder neu einspielen.
- Der Demo-Modus wartet wie das echte Gerät auf die Start- und die Turbo-Taste. Dafür gibt es dort eigene Knöpfe.
- Steht das Einsetzen von Zubehör im Text eines Wiegeschritts, bekommt es einen eigenen Schritt mit Bild.

### Behoben

- **Kocheinsatz zur falschen Zeit:** Das Einsetzen kommt jetzt immer vor dem Einwiegen, danach erscheint gleich die Waage. Pentolino merkt sich über alle Schritte, welches Zubehör schon im Topf steckt, und fragt nicht noch einmal danach.
- Das Kochwasser unter dem Kocheinsatz wurde mit den Portionen umgerechnet. Es bleibt jetzt gleich, wie beim Dampfgaren.
- Im Demo-Modus ging es nach dem Aufsetzen des Dampfgaraufsatzes erst weiter, wenn man den Deckel von Hand schloss.
- Zeitangaben in Zutatennamen wie „Kochzeit 20 Minuten“ wurden mit den Portionen umgerechnet.

## [0.10.1] - 2027-01-01

### Geändert

- **Rezept einspielen zeigt jetzt das Rezept:** Nach dem Einlesen stehen dort alle Schritte mit Gewicht, Zeit, Temperatur und Stufe. Der eingelesene Text klappt weg. Stammen die Werte von der Rezeptseite, steht das dabei.
- Passt eine Portionsgröße der Rezeptseite nicht in den Topf, sagt Pentolino, welche fehlt.

### Behoben

- Import: „Die Stufe schrittweise auf Stufe 7 erhöhen“ galt als nicht gelesen, obwohl die Endstufe übernommen war.

## [0.10.0] - 2027-01-01

### Neu

- **Import von monsieur-cuisine.com mit allen Portionsgrößen:** Lesezeichen und Android-App übernehmen Gewicht, Zeit, Temperatur und Stufe für jede Portionsgröße der Seite, die in den Topf passt. Wer das Lesezeichen schon hat, zieht es einmal neu in die Leiste. Gespeicherte Rezepte lädt die Android-App mit ↻ neu.

### Geändert

- Liegt die gewählte Portionenzahl zwischen den Größen des Originals, sagt Pentolino, dass nur die Mengen umgerechnet sind und nicht die Garzeiten.

### Behoben

- **Nach der Demo lief ein Rezept im Simulator weiter**, obwohl das Gerät verbunden war. Jetzt beginnt es am echten Gerät von vorn.
- **Dampfwasser** wurde mit den Portionen umgerechnet. Beim Dampfgaren bleibt es jetzt bei der Menge aus dem Rezept.
- Beim Dampfgaren ließen sich mehr Portionen wählen, als das Rezept vorsieht. Jetzt ist bei seiner größten Portionsgröße Schluss.
- **3D:** Deckel und Zubehör zuckten, wenn eine Bewegung von vorn begann. Jetzt geht sie weich über.
- Import: Wasser landet nicht mehr im Kocheinsatz oder im Dampfgaraufsatz, sondern im Topf.

## [0.9.0] - 2026-12-28

### Neu

- **Dein Compact in 3D:** Beim Wiegen füllt sich der aufgeschnittene Topf mit dem Gewicht, dazu „noch 150 g“, „passt“ oder „zu viel“. Vor jedem Programm zeigt das Gerät den nächsten Handgriff, etwa Deckel zu oder Messbecher ab. Seitlich ziehen dreht es, Antippen hält es an. Ohne 3D-Grafik erscheinen Standbilder.
- **Dampfgaraufsatz:** In den Einstellungen unter „Gerät“ gibst du an, ob du ihn hast. Fehlt er, sagt Pentolino das, bevor ein Rezept startet, das ihn braucht. Hast du ihn, plant auch der KI-Koch damit.
- **Weiterkochen nach einer Unterbrechung:** Pentolino merkt sich Schritt und Mengen. Von selbst startet dabei nichts.
- **Fortschritt und Endzeit:** alle Schritte auf einen Blick, dazu „fertig gegen 16:46“.
- **Küchentimer** nebenher, bis zu sechs mit Namen, und **Signaltöne** für „passt“, „zu viel“ und „fertig“, abschaltbar.
- **Manuell:** Schnellprogramme und Zielgewicht, dazu dein Compact in 3D mit Deckel, Füllhöhe und drehendem Messer. Vor dem Start prüft die Waage die Menge: Beim Vorspülen und Dampfgaren fehlt sonst Wasser. Plus und Minus lassen sich gedrückt halten.
- **Rezepte finden:** Suche auch mit Tippfehlern, Stern, Filter nach Dauer und zuletzt gekocht.
- **Rezepte bearbeiten und selbst anlegen**, ohne JSON. Von Hand Geändertes überschreibt ein neuer Import nicht.
- **KI-Koch:** schreibt Rezepte um, liest sie vom Foto und beachtet Allergien und Ernährung. Den Auftrag kannst du vorher ganz lesen.
- **Rezepttexte in fünf Sprachen einspielen:** Deutsch, Englisch, Französisch, Italienisch und Spanisch. °F, oz und lb rechnet Pentolino um. Bei Tassen und Gläsern sagt es, dass es das nicht kann.
- **Import versteht Thermomix-Rezepte besser:** Varoma, Teigstufe, Sanftrührstufe, halbe Stufen und „100 Grad“ werden zu passenden Schritten für den Compact. Was dabei geändert wurde, steht als Hinweis dabei, ebenso, wenn ein Rezept für ein anderes Monsieur-Cuisine-Gerät ist.
- **Warnung vor verlorenen Schritten:** Bleiben Zeit, Temperatur oder Stufe beim Import nur als Text stehen, sagt Pentolino das. Auch bei englischen, französischen, italienischen und spanischen Rezepten.
- **Grenzen aus der Anleitung:** Pentolino warnt bei zu langem oder zu häufigem Kneten, zu viel Mehl, mehr als 1 l auf Stufe 10 oder mit Turbo, zu viel beim Anbraten und zu wenig Wasser beim Dampfgaren. Der KI-Koch kennt diese Grenzen auch.
- **Datenschutzerklärung:** ausführlicher, auch auf Englisch und in den Einstellungen verlinkt.

### Geändert

- **Neue Startseite:** Der Compact steht groß neben dem Vorschlag für heute, darunter „Schnell“ und deine Rezepte. Die Einstellungen liegen jetzt hinter dem Zahnrad, am PC stehen die Reiter oben. STOPP bleibt immer in der Kopfzeile.
- **Designs überarbeitet:** „Aprikose“ heißt jetzt „Kürbis“ und ist kräftig gelb. Salbei und Marktblau haben helle Kopfflächen, damit das schwarze Gerät zu sehen ist. In Marktblau ist die Schrift auf gelben Marken jetzt dunkel und damit lesbar.

### Behoben

- Rezeptseiten, von denen beim Kopieren Zeit, Temperatur und Stufe fehlen, galten als kochbar. Jetzt sperrt Pentolino sie und sagt, wie es klappt.
- Import: „Einfaches Kneten“ und die Teigknet-Taste gingen verloren, Mengenspannen wie „80–100 g“ auch. Gewogene Zutaten landen im richtigen Schritt, Vorbereitetes neben dem Topf.
- Import: `100 °C/15-20 Min./Stufe 1` verlor die Temperatur, `5 Sek. Stufe 5` ohne Schrägstrich wurde zu einer Minute und „1 ½ TL“ zu einem Stück.
- `20 Min./Varoma/Stufe 1` wurde beim Import zu einer Minute Rühren.
- **Deckel und Messbecher** zählen auf der Waage nicht mehr mit. Bisher galt ein abgenommener Deckel als „herausgenommen“ oder als fehlender Topf, und beim Aufsetzen als Zutat.
- Tara direkt nach dem Verbinden konnte ein falsches Gewicht zeigen.
- Kneten startet nie länger als 1:30 min, auch bei schon gespeicherten Rezepten.
- *Manuell*: Mit einer älteren Android-WebView fehlten die Balken in den Anzeigen.

## [0.8.1] - 2026-12-24

HTML-Datei, Android-App und Web-App sind wieder auf demselben Stand.

### Neu

- **Schnellzugriffe in der Android-App:** Ein langer Druck auf das Symbol führt zu Einkaufsliste, Handsteuerung, Import und KI-Koch, wie bisher schon in der Web-App. Läuft Pentolino bereits, bleiben Kochen und Verbindung bestehen.
- **Dateien an die Android-App teilen:** Rezepte als JSON, Text, Markdown oder HTML und Sicherungen landen direkt in Pentolino. Bisher ging dort nur Text.

### Geändert

- Jedes Release bringt HTML-Datei, Android-App und Web-App jetzt aus genau demselben Stand.
- Web-App: *Als App installieren* steht jetzt gut sichtbar unten in der Seitenleiste, am Handy oben auf der Startseite. Vorher war es in den Einstellungen versteckt.

## [0.8.0] - 2026-12-24

### Neu

- **Pentolino im Netz:** [pentolino.pages.dev](https://pentolino.pages.dev/) öffnet die App direkt. Nach dem ersten Mal läuft sie ohne Internet. Geprüft in Chrome am PC, auf einem echten Handy noch nicht.
- **Als App installieren:** auf Android und am PC mit einem Tipp in Pentolino, auf iPhone und iPad mit kurzer Anleitung. Die App hält sich selbst aktuell und lädt dafür nie beim Kochen neu.
- **Teilen an die Web-App (Android):** Rezepte als Text oder Datei und Sicherungen landen direkt in Pentolino, auch wenn es schon offen ist.
- **Schnellzugriffe (Web-App auf Android und PC):** Ein langer Druck oder Rechtsklick auf das Symbol führt zu Einkaufsliste, Handsteuerung, Import und KI-Koch.
- iPhone und iPad: Dateien sichern über „Teilen“, passendes Symbol und Startbild. Fehlt Bluetooth, nennt die App jetzt auch den Browser Bluefy als Möglichkeit (mit Pentolino nicht geprüft).
- Kommt beim Import nur ein Link an, sagt die App im Browser, wie es weitergeht.

### Behoben

- Die installierte Web-App konnte nach einer neuen Version eine Startseite zeigen, deren Dateien schon fehlten.

## [0.7.4] - 2026-12-23

### Neu

- **Handy weglegen beim Kochen (Android-App):** Die Restzeit steht oben in der Statusleiste und auf dem Sperrbildschirm. Bluetooth, Ansagen und Meldungen laufen auch bei gesperrtem Handy weiter, zum Beispiel wenn die Zeit um ist oder der nächste Schritt dran ist. Geprüft im Emulator, mit echtem Gerät noch nicht.
- **Meldungen vom System am PC (HTML-Version):** Ist ein anderes Fenster vorn, meldet sich Pentolino über Windows, macOS oder Linux. Die Restzeit steht im Titel des Tabs.
- Störungen und eine verlorene Verbindung werden jetzt auch angesagt, ebenso das Ende der Zeit bei *Manuell*.
- Das alles lässt sich unter *Einstellungen → Allgemein* mit einem Schalter abstellen.
- **Dampfgaren sagt, dass es noch aufheizt:** Der Compact heizt erst auf, meist rund 10 Minuten, und zählt die Zeit erst danach herunter, auch wenn schon 120 °C angezeigt werden. Solange zeigt die App „heizt auf“ und meldet sich, wenn die Zeit losläuft.

### Behoben

- Die geschätzte Dauer eines Rezepts rechnet beim Dampfgaren das Aufheizen mit.
- Eine leere Waage zeigt nicht mehr „-0 g“.

## [0.7.3] - 2026-12-23

### Geändert

- **Herausgenommenes gilt als gewollt:** Nimmst du beim Wiegen etwas aus dem Topf, stellt sich die App von selbst auf 0 und sagt, was jetzt hineinkommt. So wird nicht zu viel nachgefüllt, und es braucht keinen Tipp. „Ab hier zählen“ entfällt.
- Legst du mehr zurück, als im Schritt hineinsoll, zählt genau das Zurückgelegte nicht als eingefüllt.

## [0.7.2] - 2026-12-23

### Neu

- **Etwas herausgenommen statt eingefüllt:** Der Ring zeigt jetzt das Minus, und die App sagt an, wie viel fehlt. Zurücklegen, oder mit „Ab hier zählen“ ab dem jetzigen Gewicht weitermachen. Steht der Topf nicht auf dem Gerät, bittet die App darum, ihn wieder einzusetzen.

### Behoben

- Die Ansage „zu viel“ kommt nach jeder Änderung der Menge wieder, nicht nur beim ersten Mal.
- Nach „Fortsetzen“ steht gleich die Restzeit in der App und nicht kurz wieder die volle Zeit.
- „Zurück“ zeigt im vorigen Schritt, was noch im Topf ist, auch wenn inzwischen etwas herausgenommen wurde.
- Die Rezeptprüfung nennt bei Hitze die richtige Höchststufe 3.
- Das Schloss in der WLAN-Liste sitzt wieder richtig.

## [0.7.1] - 2026-12-22

### Neu

- **WLAN entfernen:** Unter *Einstellungen → Gerät* lässt sich das hinterlegte WLAN aus dem Compact löschen. Er ist dann offline und bekommt keine Updates mehr über das Internet. Kochen per Bluetooth geht weiter.

### Geändert

- Wer im laufenden Betrieb die Stufe ändern will, erfährt jetzt, welche Tasten am Gerät dafür da sind. Der Regler zeigt danach wieder die Stufe, die wirklich läuft.

### Behoben

- Werte, die in einer Pause geändert wurden, laufen mit der Restzeit weiter statt mit voller Zeit von vorn.
- Wartet der Compact nicht mehr auf die Start-Taste, bittet die App nicht weiter um den Druck.

## [0.7.0] - 2026-12-22

### Neu

- **Sichern und übertragen:** Rezepte, Bewertungen, Einkaufsliste und Einstellungen in einer Datei, unter *Einstellungen → Allgemein*. Android-App und HTML-Fassung lesen dieselbe Datei, so ziehen Rezepte zwischen Handy und PC um. Beim Laden wird nichts gelöscht, die neuere Fassung gewinnt.
- **Einkaufsliste** aus mehreren Rezepten unter *Rezepte → Einkauf*: rechnet Portionen um, zählt gleiche Zutaten zusammen, zum Abhaken und Teilen.
- **Vollständigkeitsprüfung beim Import:** Die App bestätigt, dass alle Zutaten in den Schritten vorkommen, und warnt, wenn nur ein Teil einer Menge verwendet wird.
- **Passt nicht in den Topf?** Der Import rechnet solche Rezepte auf weniger Portionen herunter, statt sie abzulehnen.

### Geändert

- Vor dem Kochen steht nur noch eine kurze Zeile statt drei Kästen. Tipps zum Rezept klappen auf Tippen auf.

### Behoben

- **Import:** „Das restliche Hackfleisch (300 g)“ wird erkannt, Zutaten aus reinen Handgriffen fehlen nicht mehr, und Werbesätze werden nicht mehr zu Schritten.

## [0.6.3] - 2026-12-22

### Neu

- **Sicherheitshinweis** vor dem Kochen: beim Compact bleiben, solange er läuft.
- **Sicherheit, Datenschutz, Lizenzen** unter *Einstellungen → Allgemein*, mit den vollständigen Lizenztexten der verwendeten Schriften und Bibliotheken.

## [0.6.2] - 2026-12-22

### Neu

- **Stufe schrittweise erhöhen:** Der Import macht aus solchen Hinweisen und aus dem Programm „Rampe“ einen einzigen Schritt, zum Beispiel „Stufe 4→7“. Während das Gerät läuft, sagt die App, wann du am Compact höher stellen sollst.

### Behoben

- **Import:** Zwei Sorten desselben Gewürzes in einem Satz kommen beide ins Rezept. „Blätter“ und „Scheiben“ ziehen nicht mehr Lorbeer oder Toast vor. Zutaten mit Akzent wie Crème fraîche werden erkannt, „1 Minute 20 Sekunden“ zählt ganz.
- **Bibliothek am Handy:** Im Hochformat stehen die Knöpfe unter dem Namen, der jetzt ganz zu lesen ist.
- Klarere Meldungen, wenn STOPP nicht ankommt, eine Zutat in keinem Schritt vorkommt oder ein kopiertes Rezept abgeschnitten ist.

## [0.6.1] - 2026-12-22

### Behoben

- **Android-Handys mit randloser Anzeige:** Uhr und Akku liegen nicht mehr über Titel und STOPP, die untere Leiste hat ihre normale Höhe, und die Zeichen der Statusleiste passen zum Design.
- **WLAN ändern:** Das Fenster ragt am Handy nicht mehr rechts aus dem Bild.
- Auf kleinen Handys im Querformat steht die Menüleiste richtig an der Seite.

### Geändert

- **STOPP bleibt beim Scrollen immer im Bild.** Eine neue Seite beginnt immer oben.
- Das Adressfeld für den lokalen Server erscheint erst, wenn man „Lokaler Server“ antippt.

## [0.6.0] - 2026-12-22

### Neu

- **Android-App (APK)** für Handy, Tablet und Google TV ab Android 8, mit eigenem Bluetooth, Systemstimme und Bedienung per Fernbedienung.
- **Rezepte teilen:** In der Android-App die Rezeptseite im Browser teilen, Pentolino wählen, „Rezept übernehmen“ antippen.
- **Rezepte aktualisieren:** Ein geteiltes oder per Lesezeichen kopiertes Rezept merkt sich seine Seite. Neu geladen ersetzt es die alte Fassung, die Bewertung bleibt. Alles ist weiter offline gespeichert.
- **Schritt zurück:** Beim Kochen führt „Zurück“ zum vorigen Schritt, auch vom Abschluss aus. Ein laufendes Gerät hält dabei an, schon Eingewogenes bleibt gezählt.
- **Schalter „Automatisch weiter“** direkt beim Kochen. Ist er aus, wartet die App nach dem Wiegen und am Programmende auf „Weiter“.
- **WLAN des Compact ändern** per Bluetooth, ohne Konto. Das Passwort wird nicht gespeichert.

### Geändert

- **Kürbis-Ingwer-Suppe überarbeitet:** kräftiger angebraten, Brühe vor der Kokosmilch eingekocht und deutlich weniger Salz. Vorher rechnete das Rezept das Salz der Brühe nicht mit.
- Der Hinweis „Drücke jetzt die blinkende Start-Taste“ klebt am Hauptknopf und ist immer im Bild, ohne zu scrollen.

### Behoben

- **KI-Koch in Chrome für Android:** „Auftrag teilen“ tat nichts. Der Auftrag geht jetzt als Textdatei hinaus, die Chrome teilen kann. Ist Teilen gesperrt, wird er kopiert, und wenn auch das nicht geht, sagt die App das.
- Hinter der offenen Verbindungshilfe lässt sich nichts mehr versehentlich auswählen.

## [0.5.4] - 2026-12-22

### Geändert

- Die Ansage oben ist jetzt ein Schalter. „Ansage an“ ließ offen, ob sie an ist oder erst angeht.

## [0.5.3] - 2026-12-22

### Geändert

- Ein Turbo-Schritt geht auch weiter, wenn man die Turbo-Taste direkt am Gerät drückt, ohne vorher in der App zu tippen.

## [0.5.2] - 2026-12-22

### Behoben

- Andere Portionenzahl: Mengen in den Schritttexten werden mit umgerechnet. Vorher stand oben „0,5“ und im Text noch „1 Knoblauchzehe“.
- Andere Portionenzahl: Beim Einkochen wandert das Zielgewicht mit. Vorher verlangte die App bei halber Menge zu viel Wasser.
- Stückzahlen stehen groß und als Bruch („½ Stk.“).
- Der Hinweis auf die Start-Taste erscheint nur noch einmal und verschwindet, sobald das Gerät läuft.

## [0.5.1] - 2026-12-22

### Neu

- **Anleitung zum Einspielen:** Unter *Rezepte → Einspielen* stehen die Schritte zum Kopieren und zum Lesezeichen. Ist die Zwischenablage leer oder gesperrt, sagt die App das.

### Geändert

- Auf Fernsehern (960 × 540) gilt das kompakte Layout.

### Behoben

- Kurze Hinweise am unteren Rand blockieren den Knopf darunter nicht mehr.

## [0.5.0] - 2026-12-22

### Neu

- **Verbindungshilfe:** Pentolino fragt beim Start nach dem Compact und zeigt Schritt für Schritt, welche Taste wie lange zu drücken ist und was die Kochmütze bewirkt. „Ohne Gerät weiter“ überspringt sie.

## [0.4.1] - 2026-12-22

### Neu

- **Protokoll speichern** unter *Einstellungen → Gerät*: hält fest, was App und Gerät ausgetauscht haben. Ohne Gerätenamen und Adresse, nur als Datei auf dem eigenen Rechner.

### Behoben

- „Manuell“: Die Anzeigen links werden nicht mehr abgeschnitten, wenn man die Temperatur ändert.
- „Manuell“ zeigt ohne Gerät keine Platzhalter mehr, die wie Messwerte aussehen.

## [0.4.0] - 2026-12-21

### Geändert

- **Das echte Gerät ist jetzt der Normalfall.** Die App startet ohne Simulator. „Los geht’s“ und „Manuell“ verbinden bei Bedarf direkt mit dem Compact.
- Den Simulator gibt es als **Demo ohne Gerät** unter *Einstellungen → Gerät*. Nach einem Neustart ist er wieder aus.
- Der Hinweis auf fehlendes Bluetooth lässt sich schließen. Rezepte sind immer erreichbar.

### Behoben

- Das Ende eines Schritts wird auch erkannt, wenn das Gerät kurz vorher schon „steht“ meldet.

## [0.3.0] - 2026-12-21

Testversion mit direkter Bluetooth-Verbindung zum Monsieur Cuisine compact. Die Befehle sind am echten Gerät gemessen, ein ganzes Rezept noch nicht.

### Neu

- **Mit dem Compact verbinden:** direkt per Bluetooth, ohne Cloud, Konto und Server (Chrome oder Edge). Status, Restzeit, Temperatur, Deckel und Waage kommen vom Gerät. Reißt die Verbindung ab, verbindet sich die App selbst neu.
- **Start mit Bestätigung:** Die App überträgt die Werte, dann blinkt die Start-Taste am Gerät und wartet auf den Druck. Pause und Stopp wirken sofort.
- **Störungen im Klartext:** Die Codes E01 bis E05 und HHHH erscheinen mit Erklärung und Abhilfe.
- **Lesezeichen** zum Kopieren einer Monsieur-Cuisine-Rezeptseite mit einem Klick.
- Eigene Vibrationsmuster je nach Anlass, zum Beispiel kurz vor dem Zielgewicht, bei zu viel oder wenn die Start-Taste gedrückt werden soll.
- Das Töpfchen kocht jetzt über.

### Geändert

- Mit Temperatur oder Linkslauf gilt höchstens Stufe 3, ab Stufe 7 höchstens 10 Minuten, wie in der Anleitung des Geräts. Rezepte darüber bekommen einen Hinweis.
- Turbo hält man am echten Gerät selbst gedrückt, die App sagt wann und wie lange.

### Behoben

- Import: Titel und Orte („in die Schüssel“) werden auf echten Rezeptseiten richtig erkannt.
- „Manuell“: Linkslauf lässt sich auch vor dem Start an- und ausschalten.

## [0.2.0] - 2026-12-21

Erste veröffentlichte Version. Läuft mit dem eingebauten Simulator; ein echtes Gerät lässt sich noch nicht steuern.

### Neu

- **Waage mit Toleranz:** Steht die Waage ruhig, geht es von selbst weiter. Liegt mehr darauf als erlaubt (Standard 10 %, bei 50 g also bis 55 g), warnt die App und bleibt im Schritt, bis man reduziert oder bestätigt. Toleranz und Automatik sind einstellbar.
- **Rezept-Import** aus kopiertem deutschem Rezepttext, gespeicherten Webseiten, schema.org-Daten und JSON, auch mehrere auf einmal.
- Rezeptformat: Teilmengen, Kocheinsatz, Dampfgaraufsatz, Schüssel daneben, Topf leeren, Verrühren, „nach Geschmack“.
- Encoder für die Befehle des echten Geräts, noch nicht mit der App verbunden.
- `pentolino.html`: die ganze App in einer Datei.

### Geändert

- Die Füllmenge wird Schritt für Schritt gerechnet statt über alle Zutaten.
- Der lokale Server verlangt einen Schlüssel und ist ohne Einstellung nur auf dem eigenen Rechner erreichbar.

### Behoben

- Kommt STOPP oder Pause nicht beim Gerät an, warnt die App, statt „angehalten“ zu zeigen.
- „Manuell“ startet nicht mehr, wenn die Einstellungen nicht angekommen sind. Doppeltippen startet nur einmal.
- Ein teilweise ungültiger Befehl ändert nichts mehr am Gerät.
- Tote WLAN-Verbindungen werden erkannt, verspätete Meldungen alter Verbindungen stören nicht mehr.
- Die App läuft schon nach dem ersten Öffnen offline.
- Beschädigte Bibliothekseinträge oder voller Speicher bringen die App nicht mehr zum Absturz.
- Präparierte oder kaputte Eingaben bremsen den Import nicht mehr aus.

[0.11.2]: https://github.com/StevenDawrell/pentolino/releases/tag/v0.11.2
[0.11.1]: https://github.com/StevenDawrell/pentolino/releases/tag/v0.11.1
[0.11.0]: https://github.com/StevenDawrell/pentolino/releases/tag/v0.11.0
[0.10.1]: https://github.com/StevenDawrell/pentolino/releases/tag/v0.10.1
[0.10.0]: https://github.com/StevenDawrell/pentolino/releases/tag/v0.10.0
[0.9.0]: https://github.com/StevenDawrell/pentolino/releases/tag/v0.9.0
[0.8.1]: https://github.com/StevenDawrell/pentolino/releases/tag/v0.8.1
[0.8.0]: https://github.com/StevenDawrell/pentolino/releases/tag/v0.8.0
[0.7.4]: https://github.com/StevenDawrell/pentolino/releases/tag/v0.7.4
[0.7.3]: https://github.com/StevenDawrell/pentolino/releases/tag/v0.7.3
[0.7.2]: https://github.com/StevenDawrell/pentolino/releases/tag/v0.7.2
[0.7.1]: https://github.com/StevenDawrell/pentolino/releases/tag/v0.7.1
[0.7.0]: https://github.com/StevenDawrell/pentolino/releases/tag/v0.7.0
[0.6.0]: https://github.com/StevenDawrell/pentolino/releases/tag/v0.6.0
[0.5.4]: https://github.com/StevenDawrell/pentolino/releases/tag/v0.5.4
[0.5.3]: https://github.com/StevenDawrell/pentolino/releases/tag/v0.5.3
[0.5.2]: https://github.com/StevenDawrell/pentolino/releases/tag/v0.5.2
[0.5.1]: https://github.com/StevenDawrell/pentolino/releases/tag/v0.5.1
[0.5.0]: https://github.com/StevenDawrell/pentolino/releases/tag/v0.5.0
[0.4.1]: https://github.com/StevenDawrell/pentolino/releases/tag/v0.4.1
[0.4.0]: https://github.com/StevenDawrell/pentolino/releases/tag/v0.4.0
[0.3.0]: https://github.com/StevenDawrell/pentolino/releases/tag/v0.3.0
[0.2.0]: https://github.com/StevenDawrell/pentolino/releases/tag/v0.2.0
