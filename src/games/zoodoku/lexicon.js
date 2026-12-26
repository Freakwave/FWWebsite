export const zoodokuLexicon = {
  intro: 'In Zoodoku steht in jeder Zeile und jeder Spalte genau ein Tier. Die Hinweiskarten schließen Felder aus, bis jedes Tier – und der Apfeldieb mit Pippa – eindeutig feststeht.',
  techniques: [
    {
      id: 'row-col-exclusion',
      title: 'Zeilen- & Spalten-Ausschluss',
      level: 'Grundregel',
      summary: 'Sobald ein Tier sicher platziert ist, darf in seiner gesamten Zeile und Spalte kein weiteres Tier stehen. Markiere diese Felder direkt oder streiche sie gedanklich.',
      tip: 'Nutze das Notiz-Werkzeug, um für jedes Tier die möglichen Felder festzuhalten – gesetzte Tiere räumen sofort ganze Linien auf.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <g fill="#fdf5e4" stroke="#dec79b">
          <rect x="20" y="16" width="24" height="24" rx="4"/>
          <rect x="46" y="16" width="24" height="24" rx="4"/>
          <rect x="72" y="16" width="24" height="24" rx="4"/>
          <rect x="20" y="42" width="24" height="24" rx="4"/>
          <rect x="46" y="42" width="24" height="24" rx="4"/>
          <rect x="72" y="42" width="24" height="24" rx="4"/>
        </g>
        <circle cx="32" cy="28" r="7" fill="#e68a2e"/>
        <text x="53" y="33" font-size="13" font-weight="900" fill="#b43821">×</text>
        <text x="79" y="33" font-size="13" font-weight="900" fill="#b43821">×</text>
        <text x="27" y="59" font-size="13" font-weight="900" fill="#b43821">×</text>
        <text x="108" y="40" font-size="12" font-weight="800" fill="#163e5c">1 Tier pro</text>
        <text x="108" y="56" font-size="12" font-weight="800" fill="#b43821">Zeile &amp; Spalte</text>
      </svg>`,
    },
    {
      id: 'hidden-single',
      title: 'Versteckter Einzelkandidat',
      level: 'Grundregel',
      summary: 'Hat ein Tier nur noch ein einziges gültiges Feld – oder passt in eine Zeile bzw. Spalte nur noch ein einziges Tier –, ist dieser Platz sofort sicher.',
      tip: 'Prüfe nicht nur Tier für Tier, sondern auch Zeile für Zeile: Oft passt genau ein Tier in eine bestimmte Reihe.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="18" y="32" width="28" height="28" rx="5" fill="#f3ebdb" stroke="#d4bd94"/>
        <rect x="48" y="32" width="28" height="28" rx="5" fill="#d9f4eb" stroke="#0d8a63" stroke-width="2"/>
        <rect x="78" y="32" width="28" height="28" rx="5" fill="#f3ebdb" stroke="#d4bd94"/>
        <text x="27" y="51" font-size="13" font-weight="900" fill="#8b7a5e">×</text>
        <circle cx="62" cy="46" r="6" fill="#0d8a63"/>
        <text x="87" y="51" font-size="13" font-weight="900" fill="#8b7a5e">×</text>
        <text x="114" y="44" font-size="12" font-weight="800" fill="#163e5c">Letzter Platz</text>
        <text x="114" y="60" font-size="12" font-weight="800" fill="#0d8a63">→ sicher!</text>
      </svg>`,
    },
    {
      id: 'line-claim',
      title: 'Linien-Beanspruchung & Paare',
      level: 'Fortgeschritten',
      summary: 'Liegen alle möglichen Felder eines Tieres in derselben Zeile (oder Spalte), beansprucht dieses Tier die gesamte Linie – kein anderes Tier darf dort stehen.',
      tip: 'Auch ohne genaue Spalte sperrt ein auf eine Zeile beschränktes Tier diese Zeile für alle anderen Tiere!',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="16" y="24" width="88" height="26" rx="6" fill="#fff1d6" stroke="#e09124" stroke-width="2"/>
        <circle cx="32" cy="37" r="5" fill="#e09124"/>
        <circle cx="56" cy="37" r="5" fill="#e09124"/>
        <text x="84" y="42" font-size="13" font-weight="900" fill="#b43821">×</text>
        <text x="112" y="36" font-size="11.5" font-weight="800" fill="#163e5c">Tier nur hier</text>
        <text x="112" y="52" font-size="11.5" font-weight="800" fill="#b43821">→ sperrt Zeile</text>
      </svg>`,
    },
    {
      id: 'relational-clues',
      title: 'Nachbarschafts- & Gehege-Hinweise',
      level: 'Profi',
      summary: 'Beziehungshinweise („neben“, „im selben Gehege“, „nicht in derselben Reihe“) schränken immer beide beteiligten Tiere gleichzeitig ein.',
      tip: 'Wenn Tier A nur noch 2 mögliche Plätze hat, prüfe sofort, welche Felder für seinen Partner B überhaupt noch passen.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="20" y="20" width="76" height="54" rx="10" fill="#eaf7ee" stroke="#4c9a68" stroke-width="2.2"/>
        <circle cx="44" cy="47" r="9" fill="#e68a2e"/>
        <circle cx="72" cy="47" r="9" fill="#4c9a68"/>
        <path d="M53 47H63" stroke="#163e5c" stroke-width="2.5" stroke-dasharray="3 2"/>
        <text x="106" y="42" font-size="12" font-weight="800" fill="#163e5c">Beide Hinweise</text>
        <text x="106" y="58" font-size="12" font-weight="800" fill="#2d7a4f">→ kombinieren</text>
      </svg>`,
    },
  ],
};
