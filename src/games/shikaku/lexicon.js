export const shikakuLexicon = {
  intro: 'In Gartenbeete teilst du das gesamte Spielfeld lückenlos in rechteckige Beete auf. Jedes Beet enthält genau eine Zahl, die seiner exakten Fläche (Breite × Höhe) entspricht.',
  techniques: [
    {
      id: 'prime-and-shape',
      title: 'Primzahlen & einzige passende Form',
      level: 'Grundregel',
      summary: 'Primzahlen wie 2, 3, 5 oder 7 können nur als schmaler Streifen (1 × N oder N × 1) gelegt werden. Stößt eine Richtung an den Rand oder andere Zahlen, bleibt oft nur genau eine mögliche Lage übrig.',
      tip: 'Suche zuerst nach Primzahlen (3, 5, 7) und großen Zahlen (8, 9, 10) in Ecken oder am Rand.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="16" y="30" width="90" height="30" rx="5" fill="#e9f6df" stroke="#5c9347" stroke-width="2.5"/>
        <circle cx="31" cy="45" r="10" fill="white" stroke="#5c9347" stroke-width="1.5"/>
        <text x="27" y="50" font-size="13" font-weight="900" fill="#364531">3</text>
        <text x="114" y="42" font-size="11.5" font-weight="800" fill="#163e5c">Primzahl 3</text>
        <text x="114" y="58" font-size="11.5" font-weight="800" fill="#386b27">→ nur 1 × 3</text>
      </svg>`,
    },
    {
      id: 'cell-single-owner',
      title: 'Feld mit nur einer erreichbaren Zahl',
      level: 'Grundregel',
      summary: 'Jedes freie Feld muss am Ende zu einem Beet gehören. Kann ein Eck- oder Randfeld nur von einer einzigen Zahl erreicht werden, gehört es zwingend zu deren Beet – oft steht damit das gesamte Rechteck fest.',
      tip: 'Schau regelmäßig in die vier Brettecken und an enge Lücken zwischen fertigen Beeten: Wer kann dieses Feld überhaupt noch erreichen?',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="18" y="18" width="60" height="60" rx="6" fill="#fff5d9" stroke="#d49a2a" stroke-width="2.5" stroke-dasharray="5 3"/>
        <rect x="18" y="18" width="28" height="28" rx="4" fill="#ffe08a" opacity=".7"/>
        <circle cx="62" cy="62" r="10" fill="white" stroke="#d49a2a" stroke-width="1.5"/>
        <text x="58" y="67" font-size="13" font-weight="900" fill="#364531">4</text>
        <text x="88" y="42" font-size="11.5" font-weight="800" fill="#163e5c">Ecke nur von 4</text>
        <text x="88" y="58" font-size="11.5" font-weight="800" fill="#99670f">→ 2 × 2 fix</text>
      </svg>`,
    },
    {
      id: 'no-other-clue',
      title: 'Andere Zahlen als natürliche Grenzen',
      level: 'Fortgeschritten',
      summary: 'Da kein Beet zwei Zahlen enthalten darf, wirken benachbarte Zahlen wie feste Zäune. Eine 6 direkt neben einer anderen Zahl kann sich in diese Richtung nicht ausdehnen.',
      tip: 'Nutze eng beieinanderliegende Zahlen als Trennwände – sie schneiden fast immer falsche Rechteck-Orientierungen sofort ab.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="18" y="16" width="32" height="64" rx="5" fill="#f3ebfb" stroke="#8763b5" stroke-width="2.5"/>
        <circle cx="34" cy="48" r="10" fill="white" stroke="#8763b5" stroke-width="1.5"/>
        <text x="30" y="53" font-size="13" font-weight="900" fill="#364531">4</text>
        <circle cx="66" cy="48" r="10" fill="white" stroke="#c95c5a" stroke-width="1.8"/>
        <text x="62" y="53" font-size="13" font-weight="900" fill="#943533">2</text>
        <text x="86" y="42" font-size="11.5" font-weight="800" fill="#163e5c">Nachbarzahl</text>
        <text x="86" y="58" font-size="11.5" font-weight="800" fill="#5d3d8a">→ zwingt hochkant</text>
      </svg>`,
    },
    {
      id: 'forced-intersection',
      title: 'Sichere Kernfelder (Schnittmenge)',
      level: 'Profi',
      summary: 'Selbst wenn für eine Zahl noch zwei Rechtecke infrage kommen (z. B. 2 × 3 oder 3 × 2 in einer Ecke), überdecken beide Möglichkeiten denselben 2 × 2-Kern. Kein anderes Beet darf in diesen sicheren Kern hineinragen!',
      tip: 'Überlege dir die Überschneidung aller Varianten einer großen Zahl – sie blockiert sofort Nachbarbeete.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="16" y="16" width="72" height="44" rx="5" fill="none" stroke="#3d9989" stroke-width="2" stroke-dasharray="4 3"/>
        <rect x="16" y="16" width="44" height="68" rx="5" fill="none" stroke="#3d9989" stroke-width="2" stroke-dasharray="4 3"/>
        <rect x="16" y="16" width="44" height="44" rx="5" fill="#c7eee6" stroke="#226d60" stroke-width="2.2"/>
        <text x="34" y="43" font-size="14" font-weight="900" fill="#174f45">6</text>
        <text x="98" y="42" font-size="11.5" font-weight="800" fill="#163e5c">2 × 2-Kern</text>
        <text x="98" y="58" font-size="11.5" font-weight="800" fill="#226d60">→ immer belegt</text>
      </svg>`,
    },
  ],
};
