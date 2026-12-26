export const tentsLexicon = {
  intro: 'In Zeltplatz gehört zu jedem Baum genau ein direkt waagerecht oder senkrecht angrenzendes Zelt. Zwei Zelte dürfen sich niemals – auch nicht diagonal – berühren, und die Randzahlen geben die Zeltanzahl pro Zeile und Spalte an.',
  techniques: [
    {
      id: 'no-tree-and-zeros',
      title: 'Baumlose Felder & Nuller-Linien',
      level: 'Grundregel',
      summary: 'Jedes Feld ohne direkt angrenzenden Baum kann niemals ein Zelt tragen (×). Ebenso sind alle Felder in Zeilen oder Spalten mit Randzahl 0 sofort Gras (×).',
      tip: 'Streiche zuerst alle 0er-Reihen und baumlosen Wiesenstücke mit × – plötzlich bleiben für viele Bäume nur noch einzelne Plätze übrig.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <g fill="#edf7ee" stroke="#bdd8c1" stroke-width="1.5">
          <rect x="16" y="30" width="28" height="28" rx="4"/>
          <rect x="46" y="30" width="28" height="28" rx="4"/>
          <rect x="76" y="30" width="28" height="28" rx="4"/>
        </g>
        <path d="M30 34 22 49h16Z" fill="#2d7a4f"/>
        <text x="85" y="49" font-size="14" font-weight="900" fill="#6b8f74">×</text>
        <text x="114" y="42" font-size="11.5" font-weight="800" fill="#163e5c">Kein Baum</text>
        <text x="114" y="58" font-size="11.5" font-weight="800" fill="#467855">→ immer ×</text>
      </svg>`,
    },
    {
      id: 'tent-halo',
      title: 'Abstands-Ring um jedes Zelt',
      level: 'Grundregel',
      summary: 'Sobald du ein Zelt setzt, sind alle 8 umliegenden Felder (auch die 4 diagonalen Ecken!) automatisch für weitere Zelte gesperrt.',
      tip: 'Markiere den 8er-Ring um gesetzte Zelte sofort mit × – das deckt oft direkt die nächsten sicheren Zelte auf.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <g fill="#edf7ee" stroke="#bdd8c1">
          <rect x="20" y="10" width="24" height="24" rx="3"/>
          <rect x="46" y="10" width="24" height="24" rx="3"/>
          <rect x="72" y="10" width="24" height="24" rx="3"/>
          <rect x="20" y="36" width="24" height="24" rx="3"/>
          <rect x="46" y="36" width="24" height="24" rx="3" fill="#fff0d9"/>
          <rect x="72" y="36" width="24" height="24" rx="3"/>
          <rect x="20" y="62" width="24" height="24" rx="3"/>
          <rect x="46" y="62" width="24" height="24" rx="3"/>
          <rect x="72" y="62" width="24" height="24" rx="3"/>
        </g>
        <path d="M58 40 50 56h16Z" fill="#f0832b"/>
        <g font-size="12" font-weight="900" fill="#b43821">
          <text x="28" y="26">×</text><text x="54" y="26">×</text><text x="80" y="26">×</text>
          <text x="28" y="52">×</text><text x="80" y="52">×</text>
          <text x="28" y="78">×</text><text x="54" y="78">×</text><text x="80" y="78">×</text>
        </g>
        <text x="106" y="46" font-size="11.5" font-weight="800" fill="#163e5c">8 Nachbarn</text>
        <text x="106" y="61" font-size="11.5" font-weight="800" fill="#b43821">→ gesperrt</text>
      </svg>`,
    },
    {
      id: 'tree-common-block',
      title: 'Gemeinsames Eckfeld eines Baums',
      level: 'Fortgeschritten',
      summary: 'Hat ein freier Baum genau zwei mögliche Zeltplätze über Eck (z. B. oben und rechts), dann berühren beide Möglichkeiten dasselbe diagonale Eckfeld – dort kann also niemals ein Zelt stehen (×).',
      tip: 'Suche nach Bäumen mit L-förmigen Kandidatenpaaren: Das innere Eckfeld ist immer Gras!',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="24" y="44" width="28" height="28" rx="4" fill="#e5f3e4" stroke="#bdd8c1"/>
        <path d="M38 48 30 65h16Z" fill="#2d7a4f"/>
        <rect x="24" y="14" width="28" height="28" rx="4" fill="#fff0d9" stroke="#e09124" stroke-dasharray="3 2"/>
        <rect x="54" y="44" width="28" height="28" rx="4" fill="#fff0d9" stroke="#e09124" stroke-dasharray="3 2"/>
        <rect x="54" y="14" width="28" height="28" rx="4" fill="#ffe4dc" stroke="#b43821" stroke-width="2"/>
        <text x="63" y="33" font-size="15" font-weight="900" fill="#b43821">×</text>
        <text x="94" y="42" font-size="11.5" font-weight="800" fill="#163e5c">Egal wo Zelt</text>
        <text x="94" y="58" font-size="11.5" font-weight="800" fill="#b43821">→ Ecke ist ×</text>
      </svg>`,
    },
    {
      id: 'line-packing',
      title: 'Abstands-Packung in einer Linie',
      level: 'Profi',
      summary: 'Da Zelte nicht direkt nebeneinander stehen dürfen, passen in 3 aufeinanderfolgende freie Felder höchstens 2 Zelte (dann zwingend ganz links und ganz rechts). In ein 2er-Paar passt höchstens 1 Zelt.',
      tip: 'Wenn eine Reihe noch 2 Zelte braucht und genau eine 3er-Lücke offen hat, stehen die Zelte sofort an den beiden Enden der Lücke!',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="16" y="30" width="28" height="28" rx="4" fill="#fff0d9" stroke="#d97b29" stroke-width="1.8"/>
        <rect x="46" y="30" width="28" height="28" rx="4" fill="#edf7ee" stroke="#bdd8c1"/>
        <rect x="76" y="30" width="28" height="28" rx="4" fill="#fff0d9" stroke="#d97b29" stroke-width="1.8"/>
        <path d="M30 35 22 52h16Z" fill="#f0832b"/>
        <text x="56" y="49" font-size="14" font-weight="900" fill="#6b8f74">×</text>
        <path d="M90 35 82 52h16Z" fill="#f0832b"/>
        <rect x="114" y="32" width="24" height="24" rx="6" fill="#d7f4eb"/>
        <text x="122" y="49" font-size="14" font-weight="900" fill="#00695e">2</text>
        <text x="16" y="76" font-size="11.5" font-weight="800" fill="#163e5c">2 Zelte in 3 Feldern → außen!</text>
      </svg>`,
    },
  ],
};
