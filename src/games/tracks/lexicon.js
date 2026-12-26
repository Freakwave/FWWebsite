export const tracksLexicon = {
  intro: 'In Gleiswechsel verbindest du Start und Ziel zu einer einzigen Bahnlinie, wobei die Zahlen am Rand exakt angeben, wie viele Gleisfelder in jeder Zeile und Spalte liegen.',
  techniques: [
    {
      id: 'line-quota',
      title: 'Volle & leere Reihen abgleichen',
      level: 'Grundregel',
      summary: 'Hat eine Zeile oder Spalte bereits ihre Zielzahl an Gleisen erreicht, sind alle übrigen Felder leer (×). Fehlen genau so viele Gleise wie noch Felder offen sind, liegen dort überall Gleise (?).',
      tip: 'Nutze ?-Markierungen für sichere Gleisfelder, auch wenn ihre genaue Kurvenrichtung noch offen ist.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <g stroke="#9dc4b8" stroke-width="1.5" fill="#f3faf7">
          <rect x="16" y="30" width="28" height="28" rx="4"/>
          <rect x="46" y="30" width="28" height="28" rx="4"/>
          <rect x="76" y="30" width="28" height="28" rx="4"/>
        </g>
        <path d="M16 44H74" stroke="#c95628" stroke-width="5" stroke-linecap="round"/>
        <text x="85" y="49" font-size="14" font-weight="900" fill="#8b6244">×</text>
        <rect x="112" y="32" width="24" height="24" rx="6" fill="#d7f4eb"/>
        <text x="120" y="49" font-size="14" font-weight="900" fill="#00695e">2</text>
        <text x="16" y="76" font-size="11.5" font-weight="800" fill="#163e5c">Ziel erreicht → Rest ×</text>
      </svg>`,
    },
    {
      id: 'track-continuation',
      title: 'Offene Gleisenden fortsetzen',
      level: 'Grundregel',
      summary: 'Zeigt ein Gleis in ein Nachbarfeld, muss dieses Feld zwingend ein Gleis enthalten. Hat das Nachbarfeld nur noch eine freie Ausfahrt, steht seine Form sofort fest.',
      tip: 'Verlängere vorgegebene Start-, Ziel- und Hinweisgleise zuerst, bis eine Gabelung entsteht.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="20" y="20" width="38" height="38" rx="5" fill="#e8f5f0" stroke="#8dc2b1" stroke-width="1.8"/>
        <rect x="60" y="20" width="38" height="38" rx="5" fill="#fff2de" stroke="#d97b29" stroke-width="2" stroke-dasharray="4 3"/>
        <path d="M20 39H58" stroke="#c95628" stroke-width="6"/>
        <path d="M60 39H79V58" fill="none" stroke="#d97b29" stroke-width="5" stroke-linecap="round"/>
        <text x="108" y="38" font-size="12" font-weight="800" fill="#163e5c">Gleis zeigt</text>
        <text x="108" y="54" font-size="12" font-weight="800" fill="#c95628">→ weiterführen</text>
      </svg>`,
    },
    {
      id: 'no-closed-loop',
      title: 'Keine abgeschlossene Schleife',
      level: 'Fortgeschritten',
      summary: 'Im Gegensatz zu Flussschleife darf in Gleiswechsel niemals ein geschlossener Ring entstehen – die Strecke muss immer von Ausfahrt zu Ausfahrt führen.',
      tip: 'Würde eine Verbindung ein Teilstück zum Kreis schließen oder Start und Ziel zu früh verbinden, sperre diese Richtung mit ×.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="22" y="16" width="70" height="64" rx="7" fill="#f3faf7" stroke="#9dc4b8" stroke-width="1.8"/>
        <path d="M38 34V62H76V34" fill="none" stroke="#c95628" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
        <line x1="38" y1="34" x2="76" y2="34" stroke="#b43821" stroke-width="3" stroke-dasharray="4 3"/>
        <text x="52" y="39" font-size="15" font-weight="900" fill="#b43821">×</text>
        <text x="102" y="42" font-size="12" font-weight="800" fill="#163e5c">Kein Ring</text>
        <text x="102" y="58" font-size="12" font-weight="800" fill="#b43821">→ offen lassen</text>
      </svg>`,
    },
    {
      id: 'parity-crossings',
      title: 'Zwangsdurchgänge & Parität',
      level: 'Profi',
      summary: 'Eine Linie von Start nach Ziel teilt jede gedachte Trennlinie zwischen beiden Enden eine ungerade Anzahl Mal; liegen Start und Ziel auf derselben Seite, eine gerade Anzahl Mal.',
      tip: 'Wenn in einer Spalte mit Zielzahl 1 schon ein Gleis sicher hineinführt, kann es nicht in derselben Spalte wieder wenden.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="18" y="16" width="84" height="64" rx="7" fill="#f3faf7" stroke="#9dc4b8" stroke-width="1.8"/>
        <line x1="60" y1="12" x2="60" y2="84" stroke="#0d7a74" stroke-width="2" stroke-dasharray="4 4"/>
        <circle cx="34" cy="48" r="7" fill="#c95628"/>
        <circle cx="86" cy="48" r="7" fill="#0d7a74"/>
        <path d="M41 48H79" stroke="#d97b29" stroke-width="4" stroke-dasharray="5 3"/>
        <text x="108" y="42" font-size="12" font-weight="800" fill="#163e5c">Trennlinie</text>
        <text x="108" y="58" font-size="12" font-weight="800" fill="#0d7a74">→ 1× kreuzen</text>
      </svg>`,
    },
  ],
};
