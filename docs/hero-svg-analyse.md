# Detailanalyse aller 12 Hero-SVGs

Diese Analyse untersucht alle zwölf Hero-Illustrationen (`src/games/*/hero.svg`, `viewBox="0 0 740 440"`) sowohl **visuell** (auf Basis gerenderter Chromium-Screenshots) als auch **technisch** (SVG-Struktur, Pfadanteil, Komponenten-Wiederverwendung, Tiefenstaffelung und Farbarchitektur).

Als Qualitätsmaßstab dienen die drei stärksten Illustrationen: **Flussschleife**, **Gleiswechsel** und **Aquarium**.

---

## 1. Executive Summary: Warum die Top 3 so viel stärker wirken

Zwischen den drei Benchmark-SVGs und den übrigen neun besteht kein Zufall, sondern ein klar messbarer Unterschied in **Stilistik, Komposition und Geometrie**:

1. **Einheitlicher Editorial-Flat-Vector-Stil (ohne Kinderbuch-Outlines):**
   Die Top 3 arbeiten fast komplett **ohne dunkle Umrisslinien (`stroke`)**. Volumen und Plastizität entstehen durch **harte 2-Ton-Flächenschattierungen** (Lichtseite vs. Schattenseite) — etwa an den Tannen und Felsen in *Flussschleife*, am Kessel der Lok in *Gleiswechsel* oder am Fischkörper in *Aquarium*. Viele der schwächeren SVGs fallen dagegen in „Clipart“-Geometrie mit dünnen braunen/blauen Konturen oder weichen Radialgradienten zurück.
2. **Klare 5-Ebenen-Tiefenstaffelung über die gesamte Bildbreite:**
   Auch wenn die Spielseite links einen sanften Text-Fade überlagert, zeigen die **Übersichtskarten auf der Startseite das gesamte Bild randabfallend**. Die Top 3 füllen daher auch das linke Drittel mit gestaffelten Bergen, Hügeln, Baumgruppen oder Seetang-Rahmung. Bei den schwächeren SVGs bleiben oft 35–50 % der Fläche links und oben komplett leer.
3. **Mutige, große „Hero“-Silhouetten mit starkem Hell-Dunkel- und Warm-Kalt-Kontrast:**
   Das orange Papierboot auf türkisem Fluss, die korallenrote Lok mit petrolfarbenem Führerhaus vor kühlen Bergen, der leuchtende Clownfisch in blauen Lichtstrahlen — in allen drei Bildern dominiert **ein unverwechselbares Hauptmotiv** mit klarer Silhouette und tiefen Dunkelwerten (`#153651`, `#15796a`, `#125d8a`) als Anker.
4. **Kuratierte `<defs>`-Module statt einzeln gestreuter Primitive:**
   Die Top 3 definieren wenige, aber charakterstarke Formen (`#pine`, `#grove`, `#stone`, `#kelp`, `#coral`, `#wheel`) und staffeln sie per `scale()` in Vorder-, Mittel- und Hintergrund. Die vier jüngsten SVGs (`tents`, `akari`, `shikaku`, `kuromasu`) nutzen **0 `<use>`-Referenzen** und bauen Motive stattdessen aus rohen `<circle>`- und `<rect>`-Primitiven zusammen.
5. **Das Dateigrößen-Paradoxon:**
   Mehr Bytes und mehr Gradienten machen kein besseres Bild: *Gleiswechsel* ist mit **3,5 KB** und **1 Gradienten** das kompakteste SVG im gesamten Projekt — wirkt aber deutlich hochwertiger als *Zoodoku* (19,5 KB), *Inselbrücken* (18,5 KB) oder *Farbfelder* (15,7 KB).

### Übersichtstabelle aller 12 Hero-SVGs

| Spiel | Datei | Stufe | Größe | `<path>` | Primitive\* | Pfad-Anteil | `<use>` | Gradienten | Hauptbefund |
| :--- | :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | :--- |
| **Flussschleife** | [hero.svg](../src/games/river/hero.svg) | Benchmark | 5,1 KB | 33 | 5 | **87 %** | 30 | 2 | Referenz für Tiefe, S-Kurven-Führung & 2-Ton-Stil |
| **Gleiswechsel** | [hero.svg](../src/games/tracks/hero.svg) | Benchmark | 3,5 KB | 21 | 22 | 49 % | 17 | 1 | Referenz für starke Silhouette, Kontrast & Vordergrund-Rahmung |
| **Aquarium** | [hero.svg](../src/games/aquarium/hero.svg) | Benchmark | 7,7 KB | 43 | 21 | **67 %** | 15 | 4 | Referenz für Atmosphäre, Lichtstrahlen & stimmige Welt |
| **Inselbrücken** | [hero.svg](../src/games/bridges/hero.svg) | Ausbaufähig | 18,5 KB | 59 | 75 | 44 % | 17 | 11 | Gute Idee, aber linke Hälfte leer; flache ovale „Pfannkuchen-Inseln“ |
| **Schlangenring** | [hero.svg](../src/games/snake/hero.svg) | Ausbaufähig | 8,2 KB | 40 | 16 | 71 % | 12 | 6 | Geometrisch steifes Schlangen-Oval; kahle Sand- und Himmelsflächen |
| **Zeltplatz** | [hero.svg](../src/games/tents/hero.svg) | Ausbaufähig | 7,5 KB | 36 | 32 | 53 % | **0** | 8 | Gute Lichtstimmung, aber linke Hälfte leer; simple Dreieckstannen |
| **Farbfelder** | [hero.svg](../src/games/fields/hero.svg) | Schwach | 15,7 KB | 54 | 44 | 55 % | 29 | 10 | Riesiger leerer Himmel, winzige Elemente, kein starker Blickfang |
| **Sonnenpfad** | [hero.svg](../src/games/sunpath/hero.svg) | Schwach | 9,3 KB | 22 | 48 | 31 % | 11 | 8 | Wirkt wie ein Erklärdiagramm (gestrichelter Strahl) statt Landschaft |
| **Zoodoku** | [hero.svg](../src/games/zoodoku/hero.svg) | Schwach | 19,5 KB | 54 | 115 | 32 % | 8 | 8 | Clipart-Optik, uneinheitliche Größen/Perspektiven, flacher Hintergrund |
| **Schäfchenblick** | [hero.svg](../src/games/kuromasu/hero.svg) | Sehr schwach | 10,4 KB | 23 | 73 | 24 % | **0** | 7 | Sehr leer, primitive Kugel-Schafe & Kreiszylinder-Heuballen |
| **Laternenhof** | [hero.svg](../src/games/akari/hero.svg) | Sehr schwach | 6,7 KB | 18 | 45 | 29 % | **0** | 6 | 55 % leerer Himmel, abgeschnittener Hof, extrem klobige Geometrie |
| **Gartenbeete** | [hero.svg](../src/games/shikaku/hero.svg) | Sehr schwach | 8,7 KB | **4** | **93** | **4 %** | **0** | 5 | Besteht fast nur aus Kreisen/Rechtecken; linke Hälfte komplett leer |

*\*Primitive = Summe aus `<circle>`, `<ellipse>`, `<rect>`, `<polygon>`, `<line>`.*

---

## 2. Die drei Benchmarks (Referenz-Niveau)

### 2.1 Flussschleife — [src/games/river/hero.svg](../src/games/river/hero.svg)

![Flussschleife Hero SVG](../src/games/river/hero.svg)

* **Kennzahlen:** 5,1 KB · 33 `<path>` · 5 Primitive (87 % Pfadanteil) · 30 `<use>` · 2 Gradienten.
* **Warum es funktioniert:**
  * **Soghafte Blickführung:** Der Fluss mäandert in einer perspektivisch sauber verjüngten S-Kurve vom fernen Bergtal direkt in den Vordergrund — das Auge wandert automatisch zum Papierboot.
  * **Meisterhafte Tiefenstaffelung:** 6 klar unterscheidbare Ebenen (Himmel + Sonne + Vögel → Schneegipfel → türkise Mittelgebirge mit kleinen `#grove`-Tannen → hellgrüne Uferhügel → dunkelgrüne Vordergrundböschungen mit Steinen, Gras und Blumen → Papierboot).
  * **Facetten-Geometrie statt Primitiven:** Das Origami-Boot besteht aus nur 6 scharf geschnittenen Polygon-Flächen in warmen Orange-/Creme-Tönen, die sofort 3D-Volumen erzeugen. Selbst die Felsen (`#stone`) und Tannen (`#pine`) haben eine dedizierte Licht- und Schattenfläche.
  * **Volle Breite ohne Unruhe:** Links stehen große, gestaffelte Nadelbäume und satte grüne Böschungen, sodass sowohl die Übersichtskarte als auch das Banner mit Text-Overlay ausgewogen wirken.

---

### 2.2 Gleiswechsel — [src/games/tracks/hero.svg](../src/games/tracks/hero.svg)

![Gleiswechsel Hero SVG](../src/games/tracks/hero.svg)

* **Kennzahlen:** 3,5 KB · 21 `<path>` · 22 Primitive (49 % Pfadanteil) · 17 `<use>` · 1 Gradient.
* **Warum es funktioniert:**
  * **Maximale Wirkung bei minimaler Komplexität:** Obwohl die Lok aus klaren geometrischen Grundformen besteht, wirken diese **stilisiert-grafisch** (wie ein klassisches Reiseplakat), nicht simpel — dank präziser Proportionen, Speichenrädern (`#wheel`), Kuppelstange, Messingbändern und zweifarbiger Kessel-Schattierung.
  * **Architektonische Erdung:** Das steinerne Viadukt mit dunklen Bogen-Tiefen (`#arch`) zieht eine starke Horizontale durch das gesamte Bild und verankert den Zug glaubwürdig in der Bergwelt.
  * **Vordergrund-Silhouette:** Die drei sehr dunklen Tannen (`#195965`) ganz vorne *vor* dem Viadukt erzeugen sofortige räumliche Tiefe — ein Trick, der fast allen schwächeren SVGs fehlt.
  * **Bewegung & Dynamik:** Die ansteigende Dampfwolke und die rechts angeschnittene Waggon-Fortsetzung erzeugen das Gefühl echter Fahrt.

---

### 2.3 Aquarium — [src/games/aquarium/hero.svg](../src/games/aquarium/hero.svg)

![Aquarium Hero SVG](../src/games/aquarium/hero.svg)

* **Kennzahlen:** 7,7 KB · 43 `<path>` · 21 Primitive (67 % Pfadanteil) · 15 `<use>` · 4 Gradienten.
* **Warum es funktioniert:**
  * **Lichtführung als Hauptdarsteller:** Vier diagonale Sonnenstrahlen (`#sunBeam`) durchschneiden das Wasser von der schimmernden Oberfläche bis zum Sandboden und verbinden Himmel, Mittelgrund und Meeresgrund zu einem geschlossenen Raum.
  * **Reiche, organische Unterwasserwelt:** Geschichtete Riff-Canyons, ferne Fischschwärme als Silhouetten, Korallen (`#coral`), dreiblättriger Seetang (`#kelp`) in verschiedenen Größen, Sanddünen mit Lichtwellen, Seestern, Luftblasen und Begleitfisch.
  * **Starke Rahmung links und rechts:** Große Seetang-Büschel und Steine rahmen beide unteren Ecken ein, während der leuchtend orange Clownfisch mit weichem Bodenschatten das Zentrum dominiert.

---

## 3. Detailanalyse der 9 übrigen Hero-SVGs

### Kategorie A — Gutes Grundkonzept, aber noch zu leer oder geometrisch steif

#### 3.1 Inselbrücken — [src/games/bridges/hero.svg](../src/games/bridges/hero.svg)

![Inselbrücken Hero SVG](../src/games/bridges/hero.svg)

* **Kennzahlen:** 18,5 KB · 59 `<path>` · 75 Primitive (44 % Pfadanteil) · 17 `<use>` · 11 Gradienten.
* **Was funktioniert:** Schöne Abendstimmung (Pfirsich-Himmel trifft tiefes Meer), sympathisches Storytelling mit Leuchtturm, Doppelbrücke, warm leuchtenden Laternen und kleinem Laternenwärter.
* **Kritikpunkte — Leerraum & Komposition:**
  * **Linke Bildhälfte fast komplett leer:** Links von `x = 240` gibt es nur ein flaches blaues Rechteck (Meer) und ein pfirsichfarbenes Rechteck (Himmel) mit einer einzigen winzigen Insel — weder ferne Küstenberge, noch Segelboote, noch Vordergrund-Felsen oder Wellenstruktur.
  * **Starre Horizontlinie:** Das Meer endet an einer absolut geraden waagerechten Kante bei `y = 204`, hinter der nur drei sehr blasse, flache Halbkreise als „Hügel“ sitzen.
* **Kritikpunkte — Geometrie:**
  * **„Pfannkuchen-Inseln“:** Alle vier Inseln sind identische, extrem flache `<ellipse>`-Scheiben mit braunem Randstreifen — sie wirken wie schwebende Spielsteine statt natürlicher Felsinseln mit Höhenprofil, Buchten oder Uferfelsen.
  * **Dünne braune Outlines:** Häuser, Leuchtturm und Brücken haben harte dunkle Umrisse, was im Vergleich zum outline-freien Flat-Vector-Stil der Top 3 kleinteiliger und weniger edel wirkt.
* **Konkreter Redesign-Vorschlag:**
  * Inseln mit organischen, hügeligen Konturen, felsigen Steilküsten und echten 2-Ton-Schattierungen statt perfekter Ellipsen gestalten.
  * Den Horizont durch geschichtete ferne Insel-Silhouetten, einen fernen Leuchtturm oder Segelboote im linken Drittel beleben; im linken Vordergrund eine dunklere Fels- oder Uferkante mit Gras/Steinen als Rahmen setzen.
  * Den Leuchtturm und die Haupt-Doppelbrücke deutlich größer und selbstbewusster inszenieren, Outlines durch klare Farbflächen-Kontraste ersetzen.

---

#### 3.2 Schlangenring — [src/games/snake/hero.svg](../src/games/snake/hero.svg)

![Schlangenring Hero SVG](../src/games/snake/hero.svg)

* **Kennzahlen:** 8,2 KB · 40 `<path>` · 16 Primitive (71 % Pfadanteil) · 12 `<use>` · 6 Gradienten.
* **Was funktioniert:** Die Idee der warmen Sandstein-Oase bildet einen tollen farblichen Gegenpol zu den grünen/blauen Spielen; Smaragdgrün + Gold der Schlange kontrastiert sehr gut mit warmem Ocker.
* **Kritikpunkte — Leerraum & Komposition:**
  * **Kahle linke und mittlere Wüstenfläche:** Links von der Schlange erstreckt sich eine riesige, fast einfarbige gelbe Fläche mit einer einzigen winzigen Palme und zwei kleinen Agaven am unteren Rand.
  * **Winzige, unverbundene Oase:** Der blaue Oval-Teich rechts wirkt wie ein aufgeklebter blauer Fleck mit zwei dünnen Palmen darauf — es fehlen Ufergräser, Schilf, Felsen und Übergang in die Dünen.
* **Kritikpunkte — Geometrie:**
  * **Unnatürlich starre Schlangen-Geometrie:** Die Schlange ist ein nahezu perfektes, gleichmäßig dickes geometrisches Oval (wie eine aufgeblasene Poolnudel mit regelmäßig gesetzten gelben Punkten), und der Übergang zum dreieckigen Schwanzende links/rechts neben dem Kopf wirkt abgehackt.
  * **Abgeschnittene Trapez-Berge:** Die fernen Tafelberge bestehen aus simplen 4-Punkt-Trapezen ohne Licht-/Schattenfacetten oder Kantenstruktur.
* **Konkreter Redesign-Vorschlag:**
  * Die Schlange in einer **organisch geschwungenen, perspektivisch gestaffelten S- oder Achter-Schleife** durch Sanddünen und um markante Wüstenfelsen winden lassen (vorne dicker und detailreicher, hinten schmaler und leicht verdeckt), statt eines flachen Ovals.
  * Die Tafelberge (Mesas) mit deutlichen Licht- und Schattenseiten (Terrakotta/Ocker) staffeln, die Oase mit üppigeren Palmen-Gruppen und Felsen ausbauen und links größere Vordergrund-Kakteen/Agaven/Sandsteinfelsen als Rahmen setzen.

---

#### 3.3 Zeltplatz — [src/games/tents/hero.svg](../src/games/tents/hero.svg)

![Zeltplatz Hero SVG](../src/games/tents/hero.svg)

* **Kennzahlen:** 7,5 KB · 36 `<path>` · 32 Primitive (53 % Pfadanteil) · **0 `<use>`** · 8 Gradienten.
* **Was funktioniert:** Die warme Dämmerungsstimmung (warm leuchtende orange Zelte gegen kühles Waldgrün und Mondlicht) und die Glühwürmchen-Idee sind sehr stimmungsvoll und passen hervorragend zum Thema.
* **Kritikpunkte — Leerraum & Komposition:**
  * **Linke 45 % nahezu leer:** Links neben der einzelnen großen Tanne liegt eine riesige, detailarme grüne Wiese unter leerem graublauem Himmel — ohne Bäume, Lagerfeuer-Detail, Steine, Wegführung oder Vordergrund-Rahmung.
  * **Abrupter Polygon-Schatten auf der Wiese:** Im unteren Mittelgrund liegt ein seltsam scharfkantiges, dunkleres Grün-Polygon (`x ≈ 200`), das wie ein Geometrie-Artefakt wirkt statt wie ein weicher Hügel.
* **Kritikpunkte — Geometrie:**
  * **Sehr simple, harte Tannen & Zelte:** Die Tannen sind einfache 2-Stufen-Zickzack-Dreiecke mit geradem Rechteck-Stamm (ohne die elegant geschwungenen Äste und Gruppen-Staffelung aus *Flussschleife*), und es gibt **keine `<use>`-Module**.
  * **Flache Hintergrundberge:** Die Berge sind nur eine einzige flache, konturlose Zickzack-Silhouette ohne zweite Tiefenebene oder Baum-Horizont.
  * **Detailarme Elemente:** Die „Grasbüschel“ sind winzige 2-Bogen-Kleckse; die Zeltschnur ist eine einzelne gestrichelte graue Linie.
* **Konkreter Redesign-Vorschlag:**
  * Eine echte **Waldlichtung mit dichtem Tannen-Rahmen links und rechts** (in 3 Tiefenstufen wie bei *Flussschleife*, mit skalierten `#pine`-Gruppen), sodass die Zelte geborgen *im* Wald stehen statt auf einer kahlen Fläche.
  * Ein warm glühendes **Lagerfeuer mit Holzscheiten, Steinkreis und aufsteigenden Funken** als zweites Lichtzentrum neben dem Hauptzelt, dazu geschwungener Waldpfad, Felsen, Farne im Vordergrund und ein reicherer Nachthimmel (mehr Sterne, zarte Milchstraßen-/Wolkenbänder, schärfer modellierte Berggipfel).

---

### Kategorie B — Zu viel Leerraum, schwacher Fokus oder Diagramm-/Clipart-Optik

#### 3.4 Farbfelder — [src/games/fields/hero.svg](../src/games/fields/hero.svg)

![Farbfelder Hero SVG](../src/games/fields/hero.svg)

* **Kennzahlen:** 15,7 KB · 54 `<path>` · 44 Primitive (55 % Pfadanteil) · 29 `<use>` · 10 Gradienten.
* **Was funktioniert:** Die Idee, grüne Wiesen, goldene Getreidefelder und blaue Wasserbecken als Kulturlandschaft zu verbinden, greift das Spielprinzip (grüne & blaue Regionen) sinnvoll auf.
* **Kritikpunkte — Leerraum & Komposition:**
  * **Kein echter „Hero“-Blickfang:** Alles ist kleinteilig und gleichgewichtig verteilt — die Windmühle/Scheune am Horizont ist winzig, die kleine Holzbrücke klebt ungelenk auf der Kante eines rechteckigen Wasserbeckens, und das Auge weiß nicht, wo es zuerst hinschauen soll.
  * **40 % leerer, flacher Himmel:** Ohne markante Bergketten oder hochaufragende Bäume wirkt die obere Bildhälfte wie eine leere blaue Fläche mit drei generischen Wolken.
  * **Unruhiger Vordergrund:** Am unteren Rand stehen viele dünne, friemelige Weizenähren mit winzigen Strichen, während links davon eine große leere grüne Fläche bleibt.
* **Kritikpunkte — Geometrie:**
  * **Harte Perspektiv-Trapeze:** Die Felder und der Teich wirken wie aufgeklebte, scharfkantige Trapeze mit hellem Rahmen, die nicht organisch mit den geschwungenen Hügeln verschmelzen.
  * **Schwacher Kontrast:** Zu viele mittlere Pastell-Grün- und Gelbtöne, kaum dunkle Tiefenanker (`#153651` / `#15796a`), wodurch das Bild blass und flach wirkt.
* **Konkreter Redesign-Vorschlag:**
  * Eine **markante, große Windmühle oder ein Bauernhof-Ensemble** im rechten Mittelgrund als echten grafischen Anker im *Gleiswechsel*-Stil (starke Silhouetten, klare Dach- und Fassadenflächen in warmem Rot/Ocker/Creme).
  * Dahinter eine **geschichtete Berg- und Hügellandschaft** statt flacher Kante; die grünen und blauen „Farbfelder“ als **geschwungene, satte Patchwork-Hügel und klare Kanäle/Seen** mit tiefgrünen Baumreihen (Zypressen/Laubbäume mit 2-Ton-Schattierung) entlang der Grenzen.

---

#### 3.5 Sonnenpfad — [src/games/sunpath/hero.svg](../src/games/sunpath/hero.svg)

![Sonnenpfad Hero SVG](../src/games/sunpath/hero.svg)

* **Kennzahlen:** 9,3 KB · 22 `<path>` · 48 Primitive (31 % Pfadanteil) · 11 `<use>` · 8 Gradienten.
* **Was funktioniert:** Die Geschichte (Sonne → schräge Spiegelwolke → Regenbogenstrahl auf Kristalle) ist direkt aus der Spielmechanik abgeleitet; die Farbpalette der Kristalle (Türkis/Violett) und Sonnenblumen ist freundlich.
* **Kritikpunkte — Leerraum & Komposition:**
  * **Diagramm- statt Landschafts-Anmutung:** Durch die **gestrichelte weiße Linie** im Strahl und die isoliert schwebende, blau umrandete Spielstein-Wolke wirkt das Bild eher wie eine Physik-Grafik aus einem Schulbuch als wie eine lebendige Spielwelt.
  * **Leere linke Hälfte:** Links von `x = 260` gibt es nur blasse Dreiecks-Berge und eine große, unstrukturierte grüne Fläche ohne Vordergrund-Elemente oder Bäume.
* **Kritikpunkte — Geometrie:**
  * **Geometrisch starre Einzelobjekte:** Die Bäume sind kleine, isoliert stehende Weihnachtsbaum-Symbole mit schwebenden Ellipsen-Schatten; die Sonnenblumen bestehen aus einfachen Kreisen + Ellipsen auf geraden vertikalen Strichen; die Hintergrundberge sind reine symmetrische Dreiecke.
  * **Fehlende Licht-Integration:** Der Regenbogenstrahl und der kaum sichtbare zweite Regenbogenbogen im Hintergrund sind extrem blass und werfen kaum echtes Leuchten in die Landschaft.
* **Konkreter Redesign-Vorschlag:**
  * Die gestrichelte Diagramm-Linie komplett entfernen und stattdessen **leuchtende, semi-transparente Licht- und Regenbogenbänder** (wie die Sonnenstrahlen in *Aquarium*) durch eine **dramatische, plastische Wolkenformation** brechen lassen.
  * Eine üppige **Kristall-Grotte / Felsformation** rechts im Vordergrund und ein **dichtes Sonnenblumenfeld** im Mittelgrund gestalten, eingerahmt von echten gestaffelten Wald-Hängen links und rechts (mit 2-Ton-Bäumen im *Flussschleife*-Stil).

---

#### 3.6 Zoodoku — [src/games/zoodoku/hero.svg](../src/games/zoodoku/hero.svg)

![Zoodoku Hero SVG](../src/games/zoodoku/hero.svg)

* **Kennzahlen:** 19,5 KB (größte Datei!) · 54 `<path>` · **115 Primitive** (nur 32 % Pfadanteil!) · 8 `<use>` · 8 Gradienten.
* **Was funktioniert:** Pippa der Pinguin mit Schal, der goldene Apfel auf dem Baumstumpf, der Fuchs, die Giraffe und der Elefant erzählen sofort die Detektiv-Geschichte des Spiels.
* **Kritikpunkte — Leerraum & Komposition:**
  * **40 % leerer Himmel & flache Kulisse:** Obwohl die Datei fast 20 KB groß ist, besteht die obere Hälfte aus leerem Blau und einer flachen grünen Linie. Die Giraffe, der Zaun, der Elefant und das kleine Zelt-Gebäude stehen unverbunden auf einer planen Fläche.
  * **Linke untere Ecke kahl:** Links vom Sandweg dehnt sich eine große, leere mittelgrüne Fläche aus.
* **Kritikpunkte — Geometrie & Stil:**
  * **115 Primitive = reine Clipart-Konstruktion:** Die Bäume sind 3-Kreis-Kugeln auf braunen Rechtecken, die Büsche sind gestapelte Kreise mit bunten Punkten, der Zaun wirkt flach aufgeklebt, und die Tiere wirken wie einzelne Spiel-Icons, die in verschiedenen Größen/Perspektiven auf eine Wiese gesetzt wurden.
  * **Uneinheitliche Perspektive:** Der Sandweg ist fast von oben gesehen, der Elefant und das Gebäude streng von der Seite, Fuchs und Pinguin frontal — dadurch „sitzen“ die Figuren nicht glaubwürdig im selben Raum.
* **Konkreter Redesign-Vorschlag:**
  * Eine **echte, dichte Zoo-Parklandschaft mit Tiefenstaffelung**: geschichtete Park-Baumkronen, ein markantes **Zoo-Eingangstor oder viktorianisches Tierhaus** als Hintergrund-Architektur, sanfte Hügel und üppige Vordergrund-Blätter/Büsche links und rechts.
  * Die Tiere (Pippa, Fuchs, Giraffe, Elefant) in **einheitlichem Flat-Vector-Stil** (klare, elegante Kurven und 2-Ton-Schattierungen statt Kreis-Baukasten) und stimmiger Größenstaffelung aufeinander beziehen — z. B. Pippa groß im rechten Vordergrund mit Lupe/Apfel, der Fuchs hinter einem Busch hervorlugend, Giraffe und Elefant in stimmiger Mittelgrund-Tiefe.

---

### Kategorie C — Extrem leer & stark primitive Geometrie (höchste Redesign-Priorität)

#### 3.7 Schäfchenblick — [src/games/kuromasu/hero.svg](../src/games/kuromasu/hero.svg)

![Schäfchenblick Hero SVG](../src/games/kuromasu/hero.svg)

* **Kennzahlen:** 10,4 KB · 23 `<path>` · 73 Primitive (24 % Pfadanteil) · **0 `<use>`** · 7 Gradienten.
* **Was funktioniert:** Die Grundidee (Schafe, goldene Heuballen, rote Scheune auf grüner Weide) ist charmant und direkt mit der Spielmechanik verknüpft.
* **Kritikpunkte — Leerraum & Komposition:**
  * **Massiver Leerraum:** Die gesamte linke Bildhälfte und die oberen 45 % sind komplett leer (nur 3 schlichte Hügelstreifen in leicht unterschiedlichen Grüntönen + blauer Himmel). Keine Bäume, keine Berge, keine Hecken, keine Vordergrund-Rahmung.
  * **Isolierte Objekte:** Zwei Schafe, zwei Heuballen, ein schwebender Zaun-Abschnitt und eine winzige Scheune wirken verloren auf einer riesigen grünen Fläche.
* **Kritikpunkte — Geometrie:**
  * **Primitive Steckbaukasten-Formen:** Die Schafe bestehen aus aneinandergereihten Kreisen mit dünnen schwarzen Strichbeinen und dicker grauer Kontur; die Heuballen sind simple gelbe Zylinder mit aufgemalter Spirale und 4 abstehenden Strichen; das Gras sind 3-Strich-„V“-Zeichen.
  * **Keine Tiefenanker:** Es fehlen dunkle Farbtöne (Tannen, Baumgruppen, Schattenhänge) — alles schwimmt in hellem Hellgrün und Hellblau.
* **Konkreter Redesign-Vorschlag:**
  * Die Weide in ein **echtes, reiches Bauernhof-Tal** im *Flussschleife*-/*Gleiswechsel*-Stil einbetten: geschichtete ferne Berge, dunklere Baumgruppen/Hecken links und rechts, eine **größere, charakterstarke rote Holzscheune mit Silo und Bäumen** im Mittelgrund, ein durchlaufender perspektivischer Holzzaun.
  * Die Schafe und Heuballen **ohne dicke Outlines** im klaren Flat-Vector-Stil mit warmer 2-Ton-Schattierung, weichen Wolken-Silhouetten und plastischen Stroh-Facetten neu zeichnen — plus Vordergrund-Wiesenböschung mit Blumen, Gräsern und Zaunpfosten links/rechts.

---

#### 3.8 Laternenhof — [src/games/akari/hero.svg](../src/games/akari/hero.svg)

![Laternenhof Hero SVG](../src/games/akari/hero.svg)

* **Kennzahlen:** 6,7 KB · 18 `<path>` · 45 Primitive (29 % Pfadanteil) · **0 `<use>`** · 6 Gradienten.
* **Was funktioniert:** Der Farbkontrast zwischen tiefem Dämmerungsblau-Violett und warmem goldenem Laternenlicht hat großes atmosphärisches Potenzial.
* **Kritikpunkte — Leerraum & Komposition:**
  * **Über 55 % leerer Himmel:** Die obere Hälfte und die gesamte linke Seite bis `x = 220` bestehen ausschließlich aus einem leeren Farbverlauf mit 5 winzigen weißen Punkten als „Sterne“.
  * **Abgeschnittener Hof im Nichts:** Links bricht der gepflasterte Hof an einer scharfen schrägen Kante ab (`x ≈ 120–180`), sodass die gesamte Szene wie eine schwebende Theaterkulisse im luftleeren Raum wirkt — ein direkter Verstoß gegen das Vollbild-Landschaftsprinzip.
  * **Abgeschnittener grauer Block rechts:** Rechts steht ein undefinierbarer grauer Kasten mit grüner Wellenlinie und einem sehr schlichten Blumentopf aus 3 grünen Kreisen.
* **Kritikpunkte — Geometrie:**
  * **Extrem klobige, primitive Architektur:** Die Mauer ist ein einfaches graues Rechteck mit orangem Streifen obenauf; die Laternen bestehen aus 3 Rechtecken + einer flachen Bogenkappe + einem gelben Quadrat; die Bäume hinter der Mauer sind 4 schmale grüne Spitzen ohne Struktur.
  * **Matschige Radial-Glühflecken:** Das Licht der Laternen besteht nur aus weichen runden Radialgradienten statt gerichteter Lichtkegel über das Hofpflaster (obwohl genau das die Kernmechanik von *Akari* ist!).
* **Konkreter Redesign-Vorschlag:**
  * Den gesamten Bildraum zu einem **stimmungsvollen, umschlossenen mediterranen oder japanischen Abendhof** ausbauen: gestaffelte Dächer, Zypressen/Bäume, ferne Stadtsilhouette oder Hügel im Abendlicht über die **volle Breite** (kein Abbruch links!).
  * **Architektonische Details:** Gemauerte Steinbögen, Ziegeldächer mit Struktur, fein gearbeitete schmiedeeiserne oder steinerne Laternen (mit Sprossen, Sockelprofil und warmen Lichtflächen), Rankpflanzen, Brunnen oder Bänke im Hof.
  * **Spürbare Spielmechanik:** Klare, kreuzförmig über das Hofpflaster fallende **goldene Lichtbahnen** (wie die Lichtstrahlen in *Aquarium*), die den Hof dramatisch in warmes Licht und tiefblaue Schatten gliedern.

---

#### 3.9 Gartenbeete — [src/games/shikaku/hero.svg](../src/games/shikaku/hero.svg)

![Gartenbeete Hero SVG](../src/games/shikaku/hero.svg)

* **Kennzahlen:** 8,7 KB · **nur 4 `<path>`-Elemente!** · **93 Primitive** (**4 % Pfadanteil!**) · **0 `<use>`** · 5 Gradienten.
* **Was funktioniert:** Die Grundidee (rechteckige Hochbeete mit unterschiedlichen Pflanzen + Gartenhaus + Schmetterlinge) passt thematisch gut zu *Shikaku*.
* **Kritikpunkte — Leerraum & Komposition:**
  * **Linke Bildhälfte komplett öde:** Links von `x = 290` gibt es nur ein leeres hellblaues Himmelsfeld, zwei weiße waagerechte Zaunlatten (die Zaunpfosten beginnen erst ab `x = 260`!) und eine komplett leere, eintönige grüne Fläche.
  * **Fehlende Tiefe:** Keine Berge, keine fernen Bäume, keine Hügelstaffelung, keine Vordergrund-Rahmung.
* **Kritikpunkte — Geometrie (schlichtestes SVG im Projekt):**
  * **96 % nackte Grundformen (`<circle>`, `<rect>`, `<polygon>`):**
    * Die **Sonnenblumen** sind schlicht ein brauner Kreis in einem gelben Kreis auf einem grünen Strich (keine Blütenblätter, keine Blätter!).
    * Die **Erdbeeren** sind grüne Kreise mit roten Kreisen darauf.
    * Die **Gänseblümchen** sind grüne Kreise mit einem weißen und einem gelben Kreis darauf.
    * Der **Lavendel** sind 3 lila Kreise auf einem grünen Strich.
    * Das **Gartenhaus** ist ein beiges Rechteck mit rotem Dreiecksdach und einem braunen Rechteck als Tür.
    * Der **Baum** sind 3 überlappende grüne Kreise auf einem braunen Rechteck.
  * **Starke stilistische Kluft:** Neben *Flussschleife*, *Gleiswechsel* und *Aquarium* auf der Startseite fällt *Gartenbeete* sofort als unfertiger Platzhalter auf.
* **Konkreter Redesign-Vorschlag:**
  * **Kompletter Neuaufbau im Flat-Vector-Storybook-Stil:**
    * Hintergrund mit sanften Hügeln, entfernten Obstbäumen/Zypressen und einem **liebevoll gestalteten Gewächshaus oder Schrebergarten-Häuschen** (mit Sprossenfenstern, Dachüberstand, Rankrosen, Gießkanne).
    * Die **rechteckigen Gartenbeete** in sauberer, fließender Perspektive als hölzerne Hochbeete mit sichtbarer Maserung/Schattenseite, eingefassten Kieswegen und **echten, als `<path>` gezeichneten Pflanzen** (Sonnenblumen mit gezackten Blütenblättern und Blättern, üppiges Erdbeerlaub mit herzförmigen Beeren, schwingende Lavendelähren, Gänseblümchen-Büschel).
    * Links im Vorder- und Mittelgrund ein **Obstbaum, ein Rankgitter, Gartengeräte oder blühende Büsche**, sodass die linke Hälfte organisch eingebunden ist.

---

## 4. Konkrete Stil-Checkliste & Redesign-Prioritäten

### 8-Punkte-Regelwerk für das Niveau von Flussschleife / Gleiswechsel / Aquarium

1. **Mindestens 5 Tiefenebenen von Rand zu Rand:** Himmel (mit Lichtquelle) → ferne Berge/Silhouetten → Mittelgrund-Hügel/Architektur → Hauptmotiv-Ebene → dunklere Vordergrund-Rahmung an den unteren/seitlichen Rändern.
2. **Kein totes linkes Drittel:** Auch wenn auf der Spielseite Text links liegt, zeigen die Übersichtskarten 100 % des Bildes. Links gehören immer ruhige, aber vollwertige Landschafts- und Rahmenelemente hin (z. B. Baumgruppen, Hügel, Felsen, Seetang).
3. **2-Ton-Flächenschattierung statt Outlines:** Keine dünnen braunen/grauen `stroke`-Umrisse um Objekte; Tiefe durch klare Licht- und Schattenflächen (wie bei `#pine`, `#stone`, dem Origami-Boot oder der Lok).
4. **Dunkle Farbanker einbauen:** Jedes Bild braucht mindestens eine tiefe, gesättigte Dunkelfarbe (z. B. `#153651`, `#15796a`, `#195965`), damit helle Akzente leuchten können.
5. **Organische `<path>`-Geometrie statt Primitiven-Baukasten:** Zielwert > 55 % `<path>`-Anteil; keine Bäume aus 3 Kreisen, keine Blumen aus 2 konzentrischen Kreisen, keine flachen Ellipsen-Inseln.
6. **Wiederverwendbare `<defs>`-Module mit Maßstabsstaffelung:** 3–5 gut gezeichnete Elemente (Bäume, Felsen, Pflanzen, Wolken) definieren und mit `scale()` und Farb-Abdunklung über 3 Entfernungen staffeln.
7. **Ein starkes, klar lesbares Hero-Motiv:** Das Hauptmotiv (Boot, Lok, Fisch, Leuchtturm, Zelt+Lagerfeuer, Scheune+Schafe, Gewächshaus+Beete) sollte groß, selbstbewusst und perspektivisch konsistent im rechten/mittleren Drittel sitzen.
8. **Sparsame, gezielte Gradienten:** 1–4 Gradienten für Himmel, Wasser und Lichtstrahlen genügen — zu viele weiche Radialgradienten machen das Bild verwaschen statt knackig.

### Priorisierte Redesign-Reihenfolge

| Priorität | Spiele | Begründung |
| :--- | :--- | :--- |
| **Prio 1 (Sofort)** | **Gartenbeete** (`shikaku`), **Laternenhof** (`akari`), **Schäfchenblick** (`kuromasu`) | Fallen auf der Startseite am stärksten ab: extrem leer, fast reine Kreis-/Rechteck-Geometrie, 0 `<use>`-Module, abgeschnittene Kulisse bei *Laternenhof*. |
| **Prio 2 (Hoch)** | **Sonnenpfad** (`sunpath`), **Farbfelder** (`fields`), **Zoodoku** (`zoodoku`) | Wirken als Diagramm oder zusammengewürfelte Clipart-Szene ohne klaren Fokus und mit zu viel leerem Himmel. |
| **Prio 3 (Feinschliff)** | **Zeltplatz** (`tents`), **Schlangenring** (`snake`), **Inselbrücken** (`bridges`) | Gute Grundstimmung und passendes Thema, brauchen vor allem bessere Füllung der linken Bildhälfte, organischere Geometrie und das Entfernen von Outlines/steifen Formen. |
