export const aquariumLexicon = {
  intro: 'In Aquarium füllst du abgeschlossene Becken nach den Randzahlen mit Wasser. Durch die Schwerkraft sinkt Wasser in jedem Becken immer vollständig nach unten und füllt jede Ebene gleichmäßig.',
  techniques: [
    {
      id: 'gravity-cascade',
      title: 'Schwerkraft-Kaskade',
      level: 'Grundregel',
      summary: 'Ist ein Feld mit Wasser gefüllt, müssen alle Felder auf derselben Höhe und darunter im selben Becken ebenfalls Wasser enthalten. Umgekehrt macht ein leeres Feld (×) alle Felder derselben Ebene und darüber im Becken leer.',
      tip: 'Ein einziges Wasserfeld weit oben oder ein × weit unten entscheidet oft ein halbes Becken auf einmal!',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="24" y="12" width="64" height="72" rx="6" fill="#f5fbfd" stroke="#163e5c" stroke-width="3"/>
        <rect x="26" y="36" width="60" height="46" rx="3" fill="#3bb5e0"/>
        <line x1="26" y1="36" x2="86" y2="36" stroke="#e9fcff" stroke-width="2.5"/>
        <path d="M56 22V32M52 28l4 4 4-4" fill="none" stroke="#163e5c" stroke-width="2" stroke-linecap="round"/>
        <text x="100" y="42" font-size="12" font-weight="800" fill="#163e5c">Wasser sinkt</text>
        <text x="100" y="58" font-size="12" font-weight="800" fill="#1b88b8">→ Ebene voll</text>
      </svg>`,
    },
    {
      id: 'row-tank-slice',
      title: 'Zu breite Becken-Scheiben ausschließen',
      level: 'Grundregel',
      summary: 'Belegt ein Becken in einer Zeile z. B. 4 Felder am Stück, die Zeile braucht aber nur noch 2 Wasserfelder, dann kann dieses Becken auf dieser Höhe unmöglich gefüllt sein – alle 4 Felder sind ×.',
      tip: 'Vergleiche immer die Breite jeder Becken-Zeile mit der noch offenen Randzahl rechts!',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="14" y="30" width="90" height="28" rx="4" fill="#eef6f9" stroke="#163e5c" stroke-width="2.5"/>
        <text x="27" y="49" font-size="13" font-weight="900" fill="#b43821">×  ×  ×  ×</text>
        <rect x="114" y="32" width="24" height="24" rx="6" fill="#ffe4d6"/>
        <text x="122" y="49" font-size="14" font-weight="900" fill="#b43821">2</text>
        <text x="14" y="76" font-size="11.5" font-weight="800" fill="#163e5c">4 Felder > 2 nötig → alle ×</text>
      </svg>`,
    },
    {
      id: 'column-gravity',
      title: 'Spalten-Schwerkraft',
      level: 'Fortgeschritten',
      summary: 'In einer Spalte füllt jedes Becken immer von unten nach oben. Braucht eine Spalte z. B. noch 3 Wasserfelder, müssen die untersten möglichen Positionen gefüllt werden, bevor obere Ebenen überhaupt infrage kommen.',
      tip: 'Schaue bei hohen Spaltenzahlen zuerst ganz unten im Brett – dort ist Wasser oft zwingend.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="40" y="10" width="30" height="74" rx="5" fill="#f5fbfd" stroke="#163e5c" stroke-width="2.5"/>
        <rect x="42" y="48" width="26" height="34" fill="#3bb5e0"/>
        <text x="49" y="34" font-size="13" font-weight="900" fill="#7c97a8">?</text>
        <text x="84" y="42" font-size="12" font-weight="800" fill="#163e5c">Unten zuerst</text>
        <text x="84" y="58" font-size="12" font-weight="800" fill="#1b88b8">→ Boden sicher</text>
      </svg>`,
    },
    {
      id: 'row-subset-sum',
      title: 'Teilsummen in Zeilen',
      level: 'Profi',
      summary: 'Hat eine Zeile z. B. Becken-Abschnitte der Breiten 3, 2 und 2 bei Zielzahl 5, gibt es nur Kombinationen mit dem 3er-Abschnitt – dieser muss also sicher Wasser enthalten.',
      tip: 'Wenn eine Zeilen-Zielzahl ungerade ist und nur ein einziger Becken-Abschnitt ungerade Breite hat, ist dieser sofort Wasser!',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="12" y="30" width="44" height="26" rx="4" fill="#3bb5e0" stroke="#163e5c" stroke-width="2"/>
        <rect x="60" y="30" width="28" height="26" rx="4" fill="#eef6f9" stroke="#163e5c" stroke-width="2"/>
        <rect x="92" y="30" width="28" height="26" rx="4" fill="#eef6f9" stroke="#163e5c" stroke-width="2"/>
        <text x="30" y="48" font-size="12" font-weight="900" fill="white">3</text>
        <text x="70" y="48" font-size="12" font-weight="900" fill="#163e5c">2</text>
        <text x="102" y="48" font-size="12" font-weight="900" fill="#163e5c">2</text>
        <text x="130" y="48" font-size="13" font-weight="900" fill="#0d7a74">= 5</text>
        <text x="12" y="76" font-size="11.5" font-weight="800" fill="#163e5c">Nur mit 3 erreichbar → 3 voll</text>
      </svg>`,
    },
  ],
};
