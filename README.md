# Giemsa

Die Startseite bietet Flussschleife und Gleiswechsel mit jeweils einem
rollierenden Archiv der letzten 30 Tage. Der lokale Kalendertag bestimmt die
Rätsel. Im Spiel wählt man zwischen Leicht (6 × 8), Mittel (8 × 10) und
Knifflig (12 × 14), jeweils Spalten × Zeilen. Eine gelöste Stufe zählt für
die Tagesserie. Eingaben, Markierungen und Spielzeit werden pro Spiel, Datum und Stufe im
Browser gespeichert. Tipps erklären einen Schritt, ohne ihn auszuführen.
Das Portfolio bleibt unter
`/architectural_landing_page.html` verfügbar.

Mit `npm ci` installieren, mit `npm run dev` starten. `npm test` prüft die
Spiellogik und den Server, `npm run test:e2e` die Browserinteraktionen.
`npm run build` baut beide Seiten für `npm start`.