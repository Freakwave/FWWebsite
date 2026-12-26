export const sunpathLexicon = {
  intro: 'In Sonnenpfad füllst du alle freien Felder mit Sonnenblumen, Kristallen und Bäumen. Randzahlen geben an, wie viele Objekte ein Lichtstrahl auf seinem Weg zählt – Regenwolken lenken Sonnenlicht um 90° ab und verwandeln es in Regenbogenlicht.',
  techniques: [
    {
      id: 'ray-bounds',
      title: 'Strahl-Grenzen (0 & Voll)',
      level: 'Grundregel',
      summary: 'Zeigt ein Randstrahl 0, enthält der gesamte Pfad keines der gesuchten Objekte (Sonnenblumen im Sonnenlicht bzw. Kristalle im Regenbogenlicht). Entspricht die Zahl exakt der Anzahl freier Felder im Strahl, sind alle diese Felder sicher bestimmt.',
      tip: 'Klicke oder halte eine Randzahl, um ihren kompletten Strahlenpfad samt Wolken-Ablenkung hervorzuheben.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="16" y="32" width="24" height="24" rx="6" fill="#ffe79e" stroke="#d48c1c" stroke-width="1.8"/>
        <text x="24" y="49" font-size="13" font-weight="900" fill="#8f5400">2</text>
        <path d="M44 44H112" stroke="#f5b32e" stroke-width="5" stroke-dasharray="6 4"/>
        <circle cx="64" cy="44" r="9" fill="#ffca3a" stroke="#b5710e" stroke-width="1.5"/>
        <circle cx="96" cy="44" r="9" fill="#ffca3a" stroke="#b5710e" stroke-width="1.5"/>
        <text x="122" y="42" font-size="11.5" font-weight="800" fill="#163e5c">2 von 2</text>
        <text x="122" y="57" font-size="11.5" font-weight="800" fill="#b5710e">→ beide fix</text>
      </svg>`,
    },
    {
      id: 'cloud-refraction',
      title: 'Wolken-Ablenkung & Regenbogenlicht',
      level: 'Grundregel',
      summary: 'Vor der ersten Regenwolke zählt der Strahl nur Sonnenblumen. Nach einer Regenwolke wird er zum Regenbogenstrahl und zählt nur noch Kristalle. Bäume werden von keinem Strahl gezählt.',
      tip: 'Ein Strahl, der direkt eine Wolke trifft, kann davor keine Sonnenblumen zählen – seine Zahl gilt komplett den Kristallen dahinter!',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <path d="M18 32H74" stroke="#f5b32e" stroke-width="5"/>
        <path d="M74 32V76" stroke="#42b3e5" stroke-width="5"/>
        <line x1="62" y1="44" x2="86" y2="20" stroke="#365c78" stroke-width="4" stroke-linecap="round"/>
        <polygon points="74,56 82,66 74,76 66,66" fill="#6cc8f5" stroke="#1e6b99" stroke-width="1.4"/>
        <text x="98" y="38" font-size="11.5" font-weight="800" fill="#b5710e">Vor Wolke: 🌻</text>
        <text x="98" y="58" font-size="11.5" font-weight="800" fill="#1e6b99">Nach Wolke: 💎</text>
      </svg>`,
    },
    {
      id: 'reverse-ray-pair',
      title: 'Gegenstrahl-Vergleich',
      level: 'Fortgeschritten',
      summary: 'Ein Strahl, der denselben Pfad von der anderen Seite betritt, beleuchtet die Abschnitte mit vertauschtem Licht (Sonne ↔ Regenbogen). Die Summe beider Zahlen begrenzt sofort die Anzahl der Bäume auf dem Pfad.',
      tip: 'Vergleiche immer Start- und Endzahl eines geknickten Strahls: Zusammen verraten sie sofort, wie viele Bäume dazwischen stehen.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <path d="M24 28H92M24 64H92" stroke="#9ec9de" stroke-width="2" stroke-dasharray="4 3"/>
        <path d="M24 28H78" stroke="#f5b32e" stroke-width="5"/>
        <path d="M92 64H38" stroke="#8766d4" stroke-width="5"/>
        <text x="102" y="42" font-size="11.5" font-weight="800" fill="#163e5c">Hin + Zurück</text>
        <text x="102" y="58" font-size="11.5" font-weight="800" fill="#6b4bb8">→ Rest = Bäume</text>
      </svg>`,
    },
    {
      id: 'inventory-bounds',
      title: 'Gesamtvorrat im Blick behalten',
      level: 'Profi',
      summary: 'Die Anzeige über dem Brett zeigt genau, wie viele Sonnenblumen, Kristalle und Bäume insgesamt auf dem Feld stehen. Ist ein Objekttyp komplett platziert, kann er aus allen übrigen Feldern ausgeschlossen werden.',
      tip: 'Verbinde den Restvorrat mit den offenen Randzahlen – so findest du oft die letzten Kristalle oder Bäume ohne Raten.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="16" y="24" width="148" height="44" rx="10" fill="#fff8e3" stroke="#e3c678" stroke-width="1.8"/>
        <circle cx="42" cy="46" r="10" fill="#ffca3a"/>
        <text x="58" y="51" font-size="13" font-weight="900" fill="#0d7a74">0</text>
        <polygon points="94,36 103,46 94,56 85,46" fill="#6cc8f5"/>
        <text x="108" y="51" font-size="13" font-weight="900" fill="#163e5c">2</text>
        <path d="M138 35 130 53h16Z" fill="#469658"/>
        <text x="150" y="51" font-size="13" font-weight="900" fill="#163e5c">1</text>
      </svg>`,
    },
  ],
};
