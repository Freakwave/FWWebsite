export const bridgesLexicon = {
  intro: 'In Inselbrücken verbindest du alle Inseln durch einfache oder doppelte Holzbrücken zu einem einzigen zusammenhängenden Netz – Brücken dürfen sich niemals kreuzen.',
  techniques: [
    {
      id: 'island-capacity',
      title: 'Volle Kapazität & Schubfachprinzip',
      level: 'Grundregel',
      summary: 'Hat eine Insel z. B. die Zahl 4 und nur 2 erreichbare Nachbarn, braucht jeder Nachbar eine Doppelbrücke. Bei Zahl 3 mit 2 Nachbarn (oder 5 mit 3 Nachbarn, 7 mit 4 Nachbarn) ist mindestens 1 Brücke zu jedem Nachbarn sicher!',
      tip: 'Suche direkt zu Beginn nach 8ern (alle 4 Seiten doppelt), 6ern am Rand und 4ern in der Ecke.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <line x1="42" y1="44" x2="96" y2="44" stroke="#9e6333" stroke-width="3.2"/>
        <line x1="42" y1="52" x2="96" y2="52" stroke="#9e6333" stroke-width="3.2"/>
        <line x1="38" y1="48" x2="38" y2="82" stroke="#9e6333" stroke-width="3.2"/>
        <line x1="46" y1="48" x2="46" y2="82" stroke="#9e6333" stroke-width="3.2"/>
        <circle cx="42" cy="48" r="15" fill="#fff8eb" stroke="#9e6333" stroke-width="2.5"/>
        <text x="37" y="54" font-size="16" font-weight="900" fill="#163e5c">4</text>
        <text x="106" y="44" font-size="12" font-weight="800" fill="#163e5c">4 in Ecke</text>
        <text x="106" y="60" font-size="12" font-weight="800" fill="#9e6333">→ 2× doppelt</text>
      </svg>`,
    },
    {
      id: 'neighbor-cap',
      title: 'Nachbar-Obergrenze berücksichtigen',
      level: 'Grundregel',
      summary: 'Kann ein Nachbar nur noch 1 Brücke aufnehmen (z. B. eine 1er-Insel), bleibt für die übrigen Nachbarn entsprechend mehr Bedarf übrig – eine 3 neben einer 1 und einem weiteren Nachbarn braucht dort sofort eine Doppelbrücke.',
      tip: 'Zähle pro Richtung nicht pauschal 2, sondern immer den tatsächlich noch offenen Restbedarf der Nachbarinsel.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <line x1="36" y1="48" x2="76" y2="48" stroke="#9e6333" stroke-width="3.2"/>
        <line x1="76" y1="44" x2="124" y2="44" stroke="#9e6333" stroke-width="3.2"/>
        <line x1="76" y1="52" x2="124" y2="52" stroke="#9e6333" stroke-width="3.2"/>
        <circle cx="32" cy="48" r="12" fill="#fff8eb" stroke="#9e6333" stroke-width="2"/>
        <circle cx="76" cy="48" r="14" fill="#fff8eb" stroke="#9e6333" stroke-width="2.5"/>
        <circle cx="128" cy="48" r="12" fill="#fff8eb" stroke="#9e6333" stroke-width="2"/>
        <text x="28" y="53" font-size="13" font-weight="900" fill="#163e5c">1</text>
        <text x="71" y="53" font-size="14" font-weight="900" fill="#163e5c">3</text>
        <text x="124" y="53" font-size="13" font-weight="900" fill="#163e5c">?</text>
      </svg>`,
    },
    {
      id: 'no-isolated-component',
      title: 'Keine isolierte Inselgruppe',
      level: 'Fortgeschritten',
      summary: 'Alle Inseln müssen ein einziges Netz bilden. Zwei 1er-Inseln dürfen sich niemals direkt verbinden, und zwei 2er-Inseln dürfen keine Doppelbrücke zwischen sich haben, wenn es noch weitere Inseln gibt.',
      tip: 'Prüfe vor jeder abschließenden Brücke, ob die kleine Teilgruppe noch einen offenen Ausgang zum Rest des Archipels behält.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <line x1="38" y1="44" x2="88" y2="44" stroke="#b43821" stroke-width="3" stroke-dasharray="4 3"/>
        <line x1="38" y1="52" x2="88" y2="52" stroke="#b43821" stroke-width="3" stroke-dasharray="4 3"/>
        <circle cx="38" cy="48" r="14" fill="#fff8eb" stroke="#9e6333" stroke-width="2.2"/>
        <circle cx="88" cy="48" r="14" fill="#fff8eb" stroke="#9e6333" stroke-width="2.2"/>
        <text x="33" y="53" font-size="14" font-weight="900" fill="#163e5c">2</text>
        <text x="83" y="53" font-size="14" font-weight="900" fill="#163e5c">2</text>
        <text x="58" y="34" font-size="14" font-weight="900" fill="#b43821">×</text>
        <text x="110" y="44" font-size="11.5" font-weight="800" fill="#163e5c">Isoliert!</text>
        <text x="110" y="59" font-size="11.5" font-weight="800" fill="#b43821">max. 1 Brücke</text>
      </svg>`,
    },
    {
      id: 'connectivity-bridge',
      title: 'Kreuzungsverbot & letzte Verbindung',
      level: 'Profi',
      summary: 'Eine Brücke darf eine andere nicht kreuzen. Würde eine Brücke den einzigen verbleibenden Zugang zu einer anderen Inselgruppe abschneiden, ist sie verboten – und der Zugang selbst zwingend.',
      tip: 'Markiere unmögliche Korridore mit ×, damit du sofort siehst, welche Inseln nur noch einen rettenden Ausgang haben.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <line x1="22" y1="48" x2="104" y2="48" stroke="#9e6333" stroke-width="4"/>
        <line x1="63" y1="14" x2="63" y2="82" stroke="#b43821" stroke-width="3" stroke-dasharray="4 4"/>
        <text x="58" y="32" font-size="15" font-weight="900" fill="#b43821">×</text>
        <text x="112" y="44" font-size="11.5" font-weight="800" fill="#163e5c">Kein Kreuzen</text>
        <text x="112" y="59" font-size="11.5" font-weight="800" fill="#b43821">→ Weg frei</text>
      </svg>`,
    },
  ],
};
