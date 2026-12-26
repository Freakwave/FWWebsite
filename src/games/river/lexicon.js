export const riverLexicon = {
  intro: 'In Flussschleife muss jedes freie Feld genau zwei Verbindungen (Eingang und Ausgang) haben, und alle Verbindungen bilden zusammen eine einzige geschlossene Schleife.',
  techniques: [
    {
      id: 'degree-two',
      title: 'Sackgassen & 2-Wege-Felder',
      level: 'Grundregel',
      summary: 'Hat ein Feld wegen Rand oder Wänden nur noch zwei offene Seiten, muss der Fluss zwingend durch beide offenen Seiten fließen.',
      tip: 'Starte immer in Ecken und an schmalen Mauergängen – dort entstehen sofort Kettenreaktionen.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="26" y="14" width="68" height="68" rx="8" fill="#eef9f8" stroke="#8dc8c4" stroke-width="2"/>
        <line x1="26" y1="14" x2="94" y2="14" stroke="#163e5c" stroke-width="5" stroke-linecap="round"/>
        <line x1="26" y1="14" x2="26" y2="82" stroke="#163e5c" stroke-width="5" stroke-linecap="round"/>
        <path d="M60 82V48H94" fill="none" stroke="#19a7c7" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
        <text x="114" y="42" font-size="12" font-weight="800" fill="#163e5c">Nur 2 Seiten</text>
        <text x="114" y="58" font-size="12" font-weight="800" fill="#19a7c7">→ Kurve fix</text>
      </svg>`,
    },
    {
      id: 'mark-exclusions',
      title: 'Abgeschlossene Felder sperren',
      level: 'Grundregel',
      summary: 'Sobald ein Feld bereits zwei Flusskanten hat, können alle übrigen Seiten dieses Feldes mit × ausgeschlossen werden.',
      tip: 'Markiere ×-Sperren konsequent – oft bleibt dadurch beim Nachbarfeld genau eine neue 2-Wege-Situation übrig.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="26" y="14" width="68" height="68" rx="8" fill="#eef9f8" stroke="#8dc8c4" stroke-width="2"/>
        <path d="M26 48H94" fill="none" stroke="#19a7c7" stroke-width="8" stroke-linecap="round"/>
        <text x="54" y="29" font-size="14" font-weight="900" fill="#c7521a">×</text>
        <text x="54" y="76" font-size="14" font-weight="900" fill="#c7521a">×</text>
        <text x="110" y="44" font-size="12" font-weight="800" fill="#163e5c">Schon 2 Wege</text>
        <text x="110" y="60" font-size="12" font-weight="800" fill="#c7521a">→ Rest mit ×</text>
      </svg>`,
    },
    {
      id: 'no-premature-loop',
      title: 'Frühzeitige Kurzschleife vermeiden',
      level: 'Fortgeschritten',
      summary: 'Wenn eine Verbindung zwei Enden desselben Flussstücks schließen würde, obwohl noch andere Felder offen sind, ist diese Kante verboten (×).',
      tip: 'Folge losen Enden mit dem Blick – schließen sie nur einen Teil des Bretts ein, trenne sie mit ×.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="20" y="14" width="76" height="68" rx="8" fill="#eef9f8" stroke="#8dc8c4" stroke-width="2"/>
        <path d="M40 32V64H76V32" fill="none" stroke="#19a7c7" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
        <line x1="40" y1="32" x2="76" y2="32" stroke="#c7521a" stroke-width="3" stroke-dasharray="4 4"/>
        <text x="53" y="37" font-size="15" font-weight="900" fill="#c7521a">×</text>
        <text x="106" y="42" font-size="12" font-weight="800" fill="#163e5c">Kurzschleife</text>
        <text x="106" y="58" font-size="12" font-weight="800" fill="#c7521a">→ verboten</text>
      </svg>`,
    },
    {
      id: 'bottleneck-parity',
      title: 'Engpässe & Grenzkreuzungen',
      level: 'Profi',
      summary: 'Jede geschlossene Schleife muss eine Region genauso oft verlassen wie betreten (gerade Anzahl Übergänge). Gibt es nur zwei Durchgänge in einen Bereich, müssen beide genutzt werden.',
      tip: 'Achte bei Engstellen zwischen Mauern darauf, dass keine ungerade Anzahl Fluss-Übergänge entsteht.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="16" y="14" width="84" height="68" rx="8" fill="#eef9f8" stroke="#8dc8c4" stroke-width="2"/>
        <line x1="58" y1="14" x2="58" y2="30" stroke="#163e5c" stroke-width="4"/>
        <line x1="58" y1="44" x2="58" y2="54" stroke="#163e5c" stroke-width="4"/>
        <line x1="58" y1="68" x2="58" y2="82" stroke="#163e5c" stroke-width="4"/>
        <path d="M42 37H74M42 61H74" fill="none" stroke="#19a7c7" stroke-width="6" stroke-linecap="round"/>
        <text x="108" y="42" font-size="12" font-weight="800" fill="#163e5c">Genau 2 Tore</text>
        <text x="108" y="58" font-size="12" font-weight="800" fill="#19a7c7">→ beide aktiv</text>
      </svg>`,
    },
  ],
};
