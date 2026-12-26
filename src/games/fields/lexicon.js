export const fieldsLexicon = {
  intro: 'In Farbfelder färbst du jedes Feld grün oder blau. Jede Zahl bestimmt die exakte Größe ihres zusammenhängenden Farbfelds – gleichfarbige Gebiete mit verschiedenen Zahlen dürfen sich nicht berühren.',
  techniques: [
    {
      id: 'color-separation',
      title: 'Gleichfarbige Gebiete trennen',
      level: 'Grundregel',
      summary: 'Grenzt ein freies Feld an zwei verschiedene Zahlengruppen derselben Farbe, darf es diese Farbe nicht annehmen – es bekommt sofort die Gegenfarbe.',
      tip: 'Schau zuerst nach zwei gleichfarbigen Zahlen mit genau einem Feld Abstand: Das Feld dazwischen hat immer die Gegenfarbe!',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="18" y="28" width="32" height="32" rx="6" fill="#70b965"/>
        <rect x="54" y="28" width="32" height="32" rx="6" fill="#46a6d9" stroke="#163e5c" stroke-width="2" stroke-dasharray="4 2"/>
        <rect x="90" y="28" width="32" height="32" rx="6" fill="#70b965"/>
        <text x="30" y="49" font-size="14" font-weight="900" fill="white">3</text>
        <text x="102" y="49" font-size="14" font-weight="900" fill="white">2</text>
        <text x="130" y="42" font-size="12" font-weight="800" fill="#163e5c">Trennt</text>
        <text x="130" y="57" font-size="12" font-weight="800" fill="#1b7bb3">→ Blau</text>
      </svg>`,
    },
    {
      id: 'completed-region',
      title: 'Abgeschlossene Region einrahmen',
      level: 'Grundregel',
      summary: 'Sobald ein Farbfeld exakt seine Zielgröße erreicht hat (inkl. jeder 1), erhalten alle waagerecht und senkrecht angrenzenden freien Felder die Gegenfarbe.',
      tip: 'Starte immer bei allen 1er-Feldern: Ihre vier Nachbarn sind sofort sicher in der anderen Farbe.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="52" y="32" width="28" height="28" rx="5" fill="#70b965"/>
        <text x="62" y="51" font-size="14" font-weight="900" fill="white">1</text>
        <g fill="#46a6d9" opacity=".88">
          <rect x="52" y="2" width="28" height="26" rx="5"/>
          <rect x="52" y="64" width="28" height="26" rx="5"/>
          <rect x="22" y="32" width="26" height="28" rx="5"/>
          <rect x="84" y="32" width="26" height="28" rx="5"/>
        </g>
        <text x="118" y="44" font-size="12" font-weight="800" fill="#163e5c">Fertig</text>
        <text x="118" y="60" font-size="12" font-weight="800" fill="#1b7bb3">→ Rand Blau</text>
      </svg>`,
    },
    {
      id: 'forced-expansion',
      title: 'Erzwungene Erweiterung & Engpass',
      level: 'Fortgeschritten',
      summary: 'Braucht eine Gruppe noch weitere Felder, hat aber nur noch einen einzigen freien Ausgang, muss sie durch genau dieses Feld wachsen.',
      tip: 'Prüfe eingekesselte Gruppen am Rand – oft erzwingt ein einziges Engpass-Feld gleich mehrere Schritte.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="20" y="28" width="32" height="32" rx="6" fill="#46a6d9"/>
        <text x="32" y="49" font-size="14" font-weight="900" fill="white">3</text>
        <rect x="56" y="28" width="32" height="32" rx="6" fill="#89d0f2" stroke="#163e5c" stroke-width="2" stroke-dasharray="4 2"/>
        <rect x="20" y="64" width="32" height="22" rx="5" fill="#70b965"/>
        <rect x="20" y="2" width="32" height="22" rx="5" fill="#70b965"/>
        <text x="98" y="42" font-size="12" font-weight="800" fill="#163e5c">Nur 1 Weg</text>
        <text x="98" y="58" font-size="12" font-weight="800" fill="#1b7bb3">→ wächst nach rechts</text>
      </svg>`,
    },
    {
      id: 'unreachable-color',
      title: 'Unerreichbare Farbe',
      level: 'Profi',
      summary: 'Kann kein unfertiges Gebiet einer Farbe ein entferntes Feld mehr innerhalb seiner Maximalgröße erreichen, muss dieses Feld zur anderen Farbe gehören.',
      tip: 'Zähle die Manhattan-Distanz von den nächsten Zahlen: Ist der Weg zu weit, ist diese Farbe dort ausgeschlossen.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="16" y="30" width="28" height="28" rx="5" fill="#70b965"/>
        <text x="26" y="49" font-size="13" font-weight="900" fill="white">2</text>
        <rect x="48" y="30" width="28" height="28" rx="5" fill="#edf4f2" stroke="#b9cfc9"/>
        <rect x="80" y="30" width="28" height="28" rx="5" fill="#46a6d9" stroke="#163e5c" stroke-width="2" stroke-dasharray="4 2"/>
        <text x="116" y="42" font-size="12" font-weight="800" fill="#163e5c">Zu weit für 2</text>
        <text x="116" y="58" font-size="12" font-weight="800" fill="#1b7bb3">→ muss Blau</text>
      </svg>`,
    },
  ],
};
