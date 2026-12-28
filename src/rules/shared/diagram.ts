import type { Answers, BoardWithGenre, InputModule } from '../../rule-kit/shared/profile';

// Give a trusted pack's drawing the Kit palette. An SVG image is an isolated
// document: its elements never become part of the editor DOM or receive input.
const ink = `
:root { --blue:#155eb0; --control-primary:#155eb0; --board-cell:white; --board-ink:#20272f;
  --board-grid:#9aa6b4; --board-mark:#596a7a; --board-shade:#3b4653; --on-shade:white;
  --board-unused:#d1d5db; --pearl-white:white; --pearl-black:#171717; --pearl-gray:#969696;
  --mark-straight-fill:#dcf7ff; --mark-turning-fill:#ffe1ee;
  --mark-red:#aa3833; --mark-blue:#285e99; --mark-green:#307749;
  --mark-yellow:#ab7d10; --mark-magenta:#a63c75; --mark-cyan:#167680 }
text { font: bold 16px system-ui, sans-serif; text-anchor:middle; dominant-baseline:central }
.grid-line,.mesh-cell,.mesh-slot { stroke:var(--board-grid); stroke-width:1 }
.frame,.mesh-slot,.mesh-ring { fill:none }
.frame,.mesh-ring { stroke:var(--board-ink); stroke-width:2.5 }
.trail,.user-border { stroke:var(--blue); stroke-linecap:round; stroke-width:5 }
.rb-red { stroke:#ba2836 }
.rb-blue { stroke:#1155aa; stroke-dasharray:9 7 }
.given-border,.user-border { stroke-width:4; stroke-linecap:square }
.given-border { stroke:var(--board-ink) }
.given-link { stroke:#aaa69c; stroke-width:8; stroke-linecap:round }
.border-outline { stroke:white; stroke-width:7 }
.edge-cross,.mesh-muted,.mesh-no-knight { stroke:var(--board-mark); stroke-linecap:round; stroke-width:2 }
.mesh-dot { fill:var(--board-mark) }
.cell-link { stroke:var(--board-mark); stroke-width:2.2; stroke-linecap:round; stroke-dasharray:.1 4.7 }
.given-num,.wall-num,.user-num { font-size:25px; fill:var(--board-ink) }
.wall-num { fill:white }
.user-num { fill:var(--blue); font-weight:600 }
.mesh-letter,.mesh-arrow-num,.parrot-num { stroke:white; stroke-width:3; paint-order:stroke }
.arrow-clue,.mesh-letter,.mesh-arrow-num { font-size:18px; fill:var(--board-ink) }
.mesh-tag { font-size:10px }
.pearl,.target,.lamp { stroke:var(--board-ink); stroke-width:1.5 }
.pearl { stroke-width:2.6 }
.white { fill:white }
.black,.on-light-piece { fill:var(--board-ink) }
.blue { fill:#3463a1 }
.red { fill:#ad3b32 }
.green { fill:#277449 }
.yellow { fill:#edc939 }
.cyan { fill:#58d5e7 }
.magenta { fill:#b74286 }
.purple { fill:#79477e }
.target-letter,.lamp-letter,.key-letter { fill:white; font-size:13px }
.key-letter { font-size:19px }
.lamp-letter { font-size:12px }
.trial { color:#7943af }
.trial2 { color:#087e71 }
.trial-fill > * { fill:currentColor }
.trial-cross line,.trial-stroke :is(line,path,polyline) { stroke:currentColor }
.trial-thin :is(line,path,polyline) { stroke-width:3 }
.trial-dots :is(line,path,polyline) { stroke:currentColor;stroke-width:3;stroke-dasharray:1 6 }
.trial-symbol :is(g,path,line,rect,polygon,circle,ellipse) { stroke:currentColor;stroke-width:3 }
.trial-symbol text { paint-order:stroke fill;stroke:white;stroke-width:1 }
.target.yellow + text,.target.cyan + text { fill:var(--board-ink) }
`;

// The native room numbers start four units from a corner. Centering them
// like an ordinary clue clips the first digit against the room wall.
const pairedInk = `
text[paint-order="stroke"][font-size="13"]:not([class]) { font-size:13px; text-anchor:start }
circle[r="12"][fill^="var(--pearl-"] + :is(text.wall-num,text.pearl-number) { font-size:13px }
.kit-explicit-dot { fill:var(--blue); stroke:white; stroke-width:1.2 }
.kit-explicit-dot.trial { fill:currentColor }
.kit-blank-value:not(.trial) { color:var(--blue) }
`;

// Keep longer labels inside one pitch and leave space for a second clue in
// the corner. Use the same type size throughout a board for each mark.
function clueInk(board?: BoardWithGenre) {
  if (board?.genre === 'falling-letters' || board?.genre === 'japanese-sums' || board?.genre === 'doppelblock') {
    // A contradictory attempt (a digit on a shaded cell) must remain legible.
    const max = board.genre === 'falling-letters' ? board.cells.length : board.w;
    const size = max > 999 ? 14 : max > 99 ? 18 : 24;
    return `.user-num,.wall-num,.given-num { font-size:${size}px }
      .user-num,.trial-fill > text { paint-order:stroke fill; stroke:white; stroke-width:2.5 }`;
  }
  if (board?.genre === 'lix-loop') {
    const fill = board.grayClues ? '' : ':root { --board-unused:#eff6ff }';
    return fill + '.arrow-clue { font-size:15px }';
  }
  if (board?.genre !== 'heyajirimisaki') return '';
  const long = (pattern: RegExp) => board.cells.some(c => typeof c === 'string' && pattern.test(c));
  const circle = long(/circle:\d{3}/) ? 13 : 18;
  const arrow = long(/(?:up|down|right|left):\d{3}/) ? 11 : 16;
  return 'circle[r="15"] + text.given-num { font-size:' + circle + 'px }' +
    '.arrow-clue { font-size:' + arrow + 'px }';
}

export function diagram(content: string, box = '0 0 48 48', paired = false, board?: BoardWithGenre) {
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}"><style>${ink}${paired ? pairedInk : ''}${clueInk(board)}</style>${content}</svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
}

function trialClass(level = 0) {
  return level ? (level === 1 ? ' trial' : ' trial trial2') : '';
}

/** The pack draws both kinds of zero at the center. Keep numbers readable
 * and show independent explicit negatives in the two lower corners. */
export function shadedNumbers(api: InputModule, board: BoardWithGenre, state: Answers, marks?: Answers,
  trial?: { levels: Record<string, number[]> }) {
  const positive = (layer: string) => state[layer]?.map(n => n === 0 ? null : n) ?? [];
  const drawing = { shade: positive('shade'), value: positive('value') };
  let art = api.boardContent(board, drawing, undefined, undefined, trial);
  if (!marks) return art;
  marks.shade.forEach((n, i) => {
    const blank = marks.value[i] === 0;
    if (n !== 0 && !blank) return;
    const [x, y] = api.center(board, i);
    if (n === 0) {
      const color = trialClass(trial?.levels.shade[i]);
      art += `<circle class="kit-explicit-dot${color}" cx="${x - 14}" cy="${y + 14}" r="3.5"/>`;
    }
    if (blank) {
      const color = trialClass(trial?.levels.value[i]);
      const cross = `M${x + 11} ${y + 11}l7 7m0 -7l-7 7`;
      art += `<g class="kit-blank-value${color}" stroke-linecap="round" fill="none">` +
        `<path d="${cross}" stroke="white" stroke-width="5"/><path d="${cross}" stroke="currentColor" stroke-width="2.4"/></g>`;
    }
  });
  return art;
}

/** Only explicit player zeros need a dot. Never overlay givens, blanks, or
 * the center of a clue. Use the installed drawing's own projected centers. */
export function clueDots(api: InputModule, board: BoardWithGenre, marks: Answers, levels?: number[]) {
  return marks.shade.flatMap((value, i) => {
    if (value !== 0 || board.cells[i] === null) return [];
    const [x, y] = api.center(board, i);
    const trial = trialClass(levels?.[i]);
    return [`<circle class="kit-explicit-dot${trial}" cx="${x - 13}" cy="${y + 13}" r="3.5"/>`];
  }).join('');
}
