export const akariLexicon = {
  intro: 'In Laternenhof erleuchtest du jedes helle Hoffeld mit Laternen. Jede Mauerzahl zeigt die genaue Anzahl angrenzender Laternen, und keine zwei Laternen dürfen sich direkt anstrahlen.',
  techniques: [
    {
      id: 'wall-fill-and-zero',
      title: 'Mauerzahlen voll & Nuller-Mauern',
      level: 'Grundregel',
      summary: 'An einer 0-Mauer darf keine einzige Laterne stehen (alle Nachbarn ×). Hat eine Mauer genau so viele freie Nachbarfelder wie sie noch Laternen braucht (z. B. eine 4 mitten im Hof oder eine 2 in der Ecke), stehen dort überall Laternen.',
      tip: 'Beginne immer mit 4ern, 3ern am Rand, 2ern in Ecken und 0-Mauern – ihre Lichtstrahlen räumen sofort ganze Gänge frei.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="46" y="32" width="28" height="28" rx="4" fill="#2f3b4a"/>
        <text x="56" y="51" font-size="15" font-weight="900" fill="#fff6d6">4</text>
        <g fill="#ffe89e" stroke="#d48c1c" stroke-width="1.5">
          <circle cx="60" cy="18" r="9"/>
          <circle cx="60" cy="74" r="9"/>
          <circle cx="32" cy="46" r="9"/>
          <circle cx="88" cy="46" r="9"/>
        </g>
        <text x="108" y="42" font-size="12" font-weight="800" fill="#163e5c">4 Nachbarn</text>
        <text x="108" y="58" font-size="12" font-weight="800" fill="#b5710e">→ alle Laternen</text>
      </svg>`,
    },
    {
      id: 'unique-light-source',
      title: 'Einzige Lichtquelle für dunkle Felder',
      level: 'Grundregel',
      summary: 'Jedes helle Feld muss beleuchtet werden. Kann ein noch dunkles Feld nur von einem einzigen freien Feld (oder nur von sich selbst) angestrahlt werden, muss genau dort eine Laterne stehen.',
      tip: 'Achte auf Felder, die durch Mauern und ×-Markierungen isoliert wurden – dort muss oft eine Laterne hinein!',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="20" y="30" width="28" height="28" rx="4" fill="#2f3b4a"/>
        <rect x="50" y="30" width="28" height="28" rx="4" fill="#ffe89e" stroke="#d98212" stroke-width="2"/>
        <rect x="80" y="30" width="28" height="28" rx="4" fill="#2f3b4a"/>
        <circle cx="64" cy="44" r="8" fill="#ffd45c" stroke="#a65b14" stroke-width="1.5"/>
        <text x="116" y="42" font-size="11.5" font-weight="800" fill="#163e5c">Eingeschlossen</text>
        <text x="116" y="58" font-size="11.5" font-weight="800" fill="#b5710e">→ Laterne fix</text>
      </svg>`,
    },
    {
      id: 'wall-diagonal-block',
      title: 'Diagonale Mauerecke ausschließen',
      level: 'Fortgeschritten',
      summary: 'Braucht eine Mauer genau 1 Laterne weniger als sie freie Nachbarn hat (z. B. eine 3 mit 4 Nachbarn oder eine 1 mit 2 Nachbarn über Eck), dann enthält jedes rechtwinklige Nachbarpaar mindestens 1 Laterne – das gemeinsame diagonale Eckfeld wird also sicher beleuchtet und darf keine Laterne tragen (×)!',
      tip: 'Die wichtigste Akari-Technik: Bei einer 3 neben vier freien Feldern sind alle vier diagonalen Eckfelder sofort ×!',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="24" y="44" width="28" height="28" rx="4" fill="#2f3b4a"/>
        <text x="34" y="63" font-size="15" font-weight="900" fill="#fff6d6">1</text>
        <rect x="24" y="14" width="28" height="28" rx="4" fill="#fff4c9" stroke="#d98212" stroke-dasharray="3 2"/>
        <rect x="54" y="44" width="28" height="28" rx="4" fill="#fff4c9" stroke="#d98212" stroke-dasharray="3 2"/>
        <rect x="54" y="14" width="28" height="28" rx="4" fill="#ffe4dc" stroke="#b43821" stroke-width="2"/>
        <text x="63" y="33" font-size="15" font-weight="900" fill="#b43821">×</text>
        <text x="92" y="42" font-size="11.5" font-weight="800" fill="#163e5c">1 von 2 leuchtet</text>
        <text x="92" y="58" font-size="11.5" font-weight="800" fill="#b43821">→ Ecke ist ×</text>
      </svg>`,
    },
    {
      id: 'common-blocker',
      title: 'Gemeinsamer Licht-Blocker',
      level: 'Profi',
      summary: 'Kann ein dunkles Feld nur von zwei Feldern A und B (in Zeile und Spalte) beleuchtet werden, dann darf an ihrem Schnittpunkt keine Laterne stehen (×) – sie würde sonst beide Lichtquellen gleichzeitig blockieren.',
      tip: 'Schau bei dunklen Feldern mit nur zwei Lichtkandidaten auf deren gemeinsamen Kreuzungspunkt.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="20" y="52" width="26" height="26" rx="4" fill="#e6e2d5" stroke="#8c7b64"/>
        <rect x="20" y="18" width="26" height="26" rx="4" fill="#fff4c9" stroke="#d98212" stroke-dasharray="3 2"/>
        <rect x="64" y="52" width="26" height="26" rx="4" fill="#fff4c9" stroke="#d98212" stroke-dasharray="3 2"/>
        <rect x="64" y="18" width="26" height="26" rx="4" fill="#ffe4dc" stroke="#b43821" stroke-width="2"/>
        <text x="72" y="36" font-size="14" font-weight="900" fill="#b43821">×</text>
        <text x="100" y="42" font-size="11.5" font-weight="800" fill="#163e5c">Schnittpunkt</text>
        <text x="100" y="58" font-size="11.5" font-weight="800" fill="#b43821">→ blockt beide</text>
      </svg>`,
    },
  ],
};
