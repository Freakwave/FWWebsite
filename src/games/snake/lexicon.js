export const snakeLexicon = {
  intro: 'In Schlangenring legst du eine einzige geschlossene Schleife entlang der Gitterpunkte. Jede Zahl verrät, wie viele der vier Kanten um ihr Feld zur Schlange gehören.',
  techniques: [
    {
      id: 'zero-and-corners',
      title: 'Nullen & Ecken-Muster',
      level: 'Grundregel',
      summary: 'Um eine 0 gehören alle vier Kanten ausgeschlossen (×). Eine 3 in einer Brettecke erzwingt sofort die beiden Außenkanten, eine 1 in der Ecke schließt sie aus.',
      tip: 'Beginne jedes Rätsel bei allen 0-Feldern und den vier Ecken des Bretts.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="24" y="16" width="54" height="54" fill="#fbf5e6" stroke="#d9cba8" stroke-width="1.5"/>
        <text x="45" y="49" font-size="20" font-weight="900" fill="#234d39">3</text>
        <path d="M24 70V16H78" fill="none" stroke="#1b8a5a" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="24" cy="16" r="3.5" fill="#234d39"/>
        <circle cx="78" cy="16" r="3.5" fill="#234d39"/>
        <circle cx="24" cy="70" r="3.5" fill="#234d39"/>
        <text x="92" y="40" font-size="12" font-weight="800" fill="#163e5c">3 in Ecke</text>
        <text x="92" y="56" font-size="12" font-weight="800" fill="#1b8a5a">→ Außenkanten fix</text>
      </svg>`,
    },
    {
      id: 'adjacent-threes',
      title: 'Benachbarte & diagonale Dreien',
      level: 'Fortgeschritten',
      summary: 'Zwei 3er nebeneinander erzwingen ihre gemeinsame Mittelkante sowie beide Außenkanten parallel dazu. Zwei 3er diagonal zueinander erzwingen ihre beiden abgewandten Außenecken.',
      tip: '3-3-Paare (nebeneinander oder diagonal) sind die stärksten Startpunkte in mittleren und kniffligen Rätseln.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="22" y="22" width="38" height="44" fill="#fbf5e6" stroke="#d9cba8"/>
        <rect x="60" y="22" width="38" height="44" fill="#fbf5e6" stroke="#d9cba8"/>
        <text x="36" y="50" font-size="18" font-weight="900" fill="#234d39">3</text>
        <text x="74" y="50" font-size="18" font-weight="900" fill="#234d39">3</text>
        <path d="M22 22V66M60 22V66M98 22V66" stroke="#1b8a5a" stroke-width="5" stroke-linecap="round"/>
        <text x="108" y="40" font-size="12" font-weight="800" fill="#163e5c">3 neben 3</text>
        <text x="108" y="56" font-size="12" font-weight="800" fill="#1b8a5a">→ 3 Parallelen</text>
      </svg>`,
    },
    {
      id: 'vertex-degree',
      title: 'Knoten-Regel (0 oder 2 Kanten)',
      level: 'Grundregel',
      summary: 'An jedem Gitterpunkt treffen sich entweder 0 oder genau 2 Schlangenkanten – niemals 1 (Sackgasse) und niemals 3 (Verzweigung).',
      tip: 'Hat ein Punkt bereits 2 Kanten, markiere die anderen mit ×. Hat ein Punkt 1 Kante und nur noch 1 freien Ausgang, verlängere sie!',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <line x1="54" y1="16" x2="54" y2="80" stroke="#d9cba8" stroke-width="2"/>
        <line x1="22" y1="48" x2="86" y2="48" stroke="#d9cba8" stroke-width="2"/>
        <path d="M22 48H54V16" fill="none" stroke="#1b8a5a" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="54" cy="48" r="4.5" fill="#234d39"/>
        <text x="66" y="52" font-size="14" font-weight="900" fill="#c7521a">×</text>
        <text x="49" y="72" font-size="14" font-weight="900" fill="#c7521a">×</text>
        <text x="98" y="42" font-size="12" font-weight="800" fill="#163e5c">Punkt voll</text>
        <text x="98" y="58" font-size="12" font-weight="800" fill="#c7521a">→ keine Gabelung</text>
      </svg>`,
    },
    {
      id: 'inside-outside',
      title: 'Innen-/Außen-Parität',
      level: 'Profi',
      summary: 'Die fertige Schlange teilt das Brett in ein klares Innen und Außen. Jede Schlangenkante wechselt zwischen innen und außen – eine 0 hat innen/außen immer auf derselben Seite.',
      tip: 'Stell dir vor, Felder außerhalb der Schleife wären „Wüste“ und innerhalb „Oase“ – so erkennst du unmögliche Kanten sofort.',
      diagram: `<svg viewBox="0 0 180 96" aria-hidden="true">
        <rect x="20" y="16" width="76" height="64" rx="8" fill="#f7eed8" stroke="#d9cba8"/>
        <rect x="38" y="30" width="40" height="36" rx="5" fill="#d3f2e3" stroke="#1b8a5a" stroke-width="4.5"/>
        <text x="46" y="52" font-size="11" font-weight="900" fill="#146342">Innen</text>
        <text x="104" y="42" font-size="12" font-weight="800" fill="#163e5c">Jede Kante</text>
        <text x="104" y="58" font-size="12" font-weight="800" fill="#1b8a5a">trennt In/Out</text>
      </svg>`,
    },
  ],
};
