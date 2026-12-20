# Giemsa

Die Startseite bietet Flussschleife und Gleiswechsel mit jeweils einem
rollierenden Archiv der letzten 30 Tage. Der lokale Kalendertag bestimmt die
Rätsel. Im Spiel wählt man zwischen Leicht (6 × 8), Mittel (8 × 10) und
Knifflig (12 × 14), jeweils Spalten × Zeilen. Eine gelöste Stufe zählt für
die Tagesserie. Eingaben, Markierungen und Spielzeit werden pro Spiel, Datum und Stufe im
Browser gespeichert. Tipps erklären einen Schritt, ohne ihn auszuführen.
Mit `npm ci` installieren, mit `npm run dev` starten. `npm test` prüft die
Spiellogik und den Server, `npm run test:e2e` die Browserinteraktionen.
`npm run build` baut die Spieleseite und die Datenschutzseite für `npm start`.

## Rätselauswahl

`npm run puzzles` erzeugt den Katalog in `src/js/puzzles.js` neu. Dieser
Schritt läuft bewusst nicht im Browser oder bei jedem Build. Gespeichert
werden je Spiel und Stufe 366 Startwerte mit den zugehörigen Vorgaben.
Nach jedem Durchlauf wird das Feld gespiegelt (vier Ausrichtungen).
Bei Änderungen an den Layout-Generatoren den Katalog neu erzeugen und
bei geänderten Tagesrätseln die Spielstandsversion anpassen.
Flussrouten bevorzugen dabei viele Richtungswechsel statt langer Geraden.

| Stufe | Vorgegebene Gleise inkl. Enden | Direkt erkennbare Flusskanten | Widerspruchsschritte |
| --- | --- | --- | --- |
| Leicht | 20–25 % | 50–70 % | 0 |
| Mittel | 10–15 % | 30–50 % | 1–18 |
| Knifflig | 5–10 % | 15–30 % | mindestens 30 |

Die Bewertung gilt für alle vier Ausrichtungen bei fester Prüfreihenfolge
und ist keine Schätzung der Spielzeit. Direkt
erkennbar sind Kanten an Feldern mit nur zwei offenen Seiten. Ein
Widerspruchsschritt schließt eine Annahme aus, weil sie nach Anwendung
der Anschluss- und Zahlenregeln z. B. eine Teilschleife, einen abgetrennten
Bereich oder eine unerfüllbare Randzahl ergibt. Nur wenn die Regeln jedes
Feld eindeutig festlegen, darf ein Kandidat in den Katalog.