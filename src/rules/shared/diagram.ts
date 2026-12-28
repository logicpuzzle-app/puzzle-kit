import type { InputView } from '../../rule-kit/shared/actions';
import { branches } from '../../rule-kit/shared/marks';
import { sites } from './sites';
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
.loop-green { stroke:#187447 }
.rgb-label { font-size:10px; fill:#111; paint-order:stroke fill; stroke:#ffffff99; stroke-width:1.3 }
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
  if (board?.genre === 'mountain-climber') return '.loop-green { stroke:#187447; stroke-dasharray:9 7 }';
  if (board?.genre === 'decoration-tree') {
    const colors = branches.map(b => `.branch-${b.name} { stroke:${b.ink} }`).join('\n');
    return `${colors}
      .tree-label { font-size:10px; fill:#111; paint-order:stroke fill; stroke:#ffffff99; stroke-width:1.3 }
      circle[fill="#393a35"] + .tree-label { font-size:12px; fill:white; stroke:none }
      .trial-stroke .trail { stroke-dasharray:7 4 }`;
  }
  if (board?.genre === 'venn') return `.target-letter { font-size:11px }
    text[font-size="12"] { font-size:12px; dominant-baseline:auto }`;
  if (board?.genre === 'redemption') return '.mesh-arrow-num { font-size:15px }';
  if (board?.genre === 'line-of-sight') return '.arrow-clue { font-size:16px }';
  if (board?.genre === 'crosswall' || board?.genre === 'heyapin')
    return '.given-num { font-size:20px; stroke:white; stroke-width:3; paint-order:stroke }';
  if (board?.genre === 'crossstitch') {
    const long = board.cells.some(v => typeof v === 'string' && /:\d{3}$/.test(v));
    return '.mesh-arrow-num { font-size:' + (long ? 13 : 16) + 'px }';
  }
  if (board?.genre === 'kin-kon-kan') return '.mesh-arrow-num { font-size:16px }';
  if (board?.genre === 'wagiri') return '.mesh-arrow-num { font-size:15px; stroke-width:4 }';
  if (board?.genre === 'nikuzuke') {
    const digits = board.cells.reduce<number>((n, v) => typeof v === 'number' ? Math.max(n, String(v).length) : n, 1);
    return `.given-link { stroke:#6e7480; stroke-width:6 }
      .given-num { font-size:${digits > 3 ? 12 : digits > 2 ? 15 : 21}px; stroke:white; stroke-width:3; paint-order:stroke }`;
  }
  if (board?.genre === 'falling-letters' || board?.genre === 'japanese-sums' || board?.genre === 'doppelblock') {
    // A contradictory attempt (a digit on a shaded cell) must remain legible.
    const max = board.genre === 'falling-letters' ? board.cells.length : board.w;
    const size = max > 999 ? 14 : max > 99 ? 18 : 24;
    return `.user-num,.wall-num,.given-num { font-size:${size}px }
      .user-num,.trial-fill > text { paint-order:stroke fill; stroke:white; stroke-width:2.5 }`;
  }
  if (board?.genre === 'pencils' || board?.genre === 'balloon-box' || board?.genre === 'fire-walk') {
    const digits = board.cells.reduce<number>((width, c) => typeof c === 'number' ? Math.max(width, String(c).length) : width, 1);
    const size = digits > 3 ? 13 : digits > 2 ? 16 : board.genre === 'fire-walk' ? 22 : 19;
    // A fire turn replaces the center of its square. Keep the small
    // question mark or number above that inset, including on a solution.
    const corner = board.genre === 'fire-walk' ?
      'g[transform$="scale(.5)"] > text.given-num { transform:translate(-2px,-10px); font-size:18px; stroke:var(--mark-turning-fill) }' : '';
    return `${corner}
      .kit-no-line:not(.trial) { color:var(--blue) }
      .kit-no-border:not(.trial) { color:#a3460a }
      .user-border { stroke:#a3460a }
      .given-num { font-size:${size}px; paint-order:stroke fill; stroke:white; stroke-width:3.5; stroke-linejoin:round }`;
  }
  if (board?.genre === 'topo') {
    // Leave the pack's 26-unit strip around an average clear even when
    // both cells contain two digits and the average itself is 98.5.
    return `.user-num,.given-num { font-size:16px }
      text[font-size="12"] { font-size:10.5px; font-weight:600 }
      text[font-size="13"] { font-size:13px }`;
  }
  if (board?.genre === 'key-west' || board?.genre === 'kazuburo')
    return `.user-num,.given-num,.wall-num { font-size:21px }
      text[font-size="13"] { font-size:13px; text-anchor:start }
      .user-num,.trial-fill > text { paint-order:stroke fill; stroke:white; stroke-width:4 }`;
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

/** Diagonal links are painted last by the pack. Reserve the center of
 * each clue, including question marks, without changing its linked cells.
 * Fixed zeroes on printed links are constraints, not player crosses. */
export function linkBoard(api: InputModule, board: BoardWithGenre, marks?: Answers,
  trial?: { levels: Record<string, number[]> }) {
  const content = api.boardContent(board, { border: marks?.border ?? [] }, undefined, undefined, trial);
  if (!board.vertexClues?.some(Boolean)) return content;
  let space = '';
  board.cells.forEach((value, slot) => {
    if (value === null) return;
    const [x, y] = api.center(board, slot);
    space += `<circle cx="${x}" cy="${y}" r="15" fill="black"/>`;
  });
  if (!space) return content;
  return '<defs><mask id="link-space"><rect width="100%" height="100%" fill="white"/>' +
    space + '</mask></defs><style>path.given-link { mask:url(#link-space) }</style>' + content;
}

/** A beam label and count share a 30-unit strip. Split longer labels
 * at their field boundary, using the installed frame centers. */
export function mirrorBoard(api: InputModule, board: BoardWithGenre, state: Answers,
  trial?: { levels: Record<string, number[]> }) {
  const spaces = api.outsideSpaces(board);
  let pairs = '';
  const outside = board.outside?.map((value, slot) => {
    if (typeof value !== 'string' || value.length <= 3) return value;
    const parts = /^(2?)([a-zA-Z]):(\?|\d{1,3})$/.exec(value);
    if (!parts) throw Error('Invalid mirror label');
    const [, second, letter, count] = parts;
    const [x, y] = spaces[slot].center;
    const fill = second ? 'var(--mark-blue)' : 'var(--board-ink)';
    pairs += `<g fill="${fill}"><rect x="${x - 4}" y="${y - 4}" width="8" height="8" fill="white"/>` +
      `<text x="${x}" y="${y - 7}" style="font-size:13px">${second ? '②' : ''}${letter}</text>` +
      `<text x="${x}" y="${y + 7}" style="font-size:13px">${count}</text></g>`;
    return null;
  });
  return api.boardContent(outside ? { ...board, outside } : board, state, undefined, undefined, trial) + pairs;
}

function trialClass(level = 0) {
  return level ? (level === 1 ? ' trial' : ' trial trial2') : '';
}

/** A sparse dot puzzle has a potential segment for every pair of points.
 * Keep the pack's polygon lanes and House colors. With clues hidden, use
 * the actual projection: an empty clue sheet has different endpoints. */
export function pointLines(view: InputView, visible: BoardWithGenre, marks?: Answers,
  trial?: { levels: Record<string, number[]> }) {
  const { api, board, mapping: { domain, segments, problem } } = view;
  if (!domain && !segments) throw Error('Missing point projection');
  const vertex = !!segments;
  const pairs = segments?.pairs ?? domain!.pairs;
  const fixed = segments?.fixed ?? domain!.line;
  const layer = vertex ? 'vertexLine' : 'line';
  const line = marks?.[layer] ?? [];
  const hidden = board !== visible;
  // A given frame is part of the problem. Preserve it without the answer
  // layer, but never turn a fixed gap into a user-entered exclusion.
  const positive = hidden ? [] : fixed.map((f, i) => (f ?? line[i]) || null);
  const state: Answers = vertex ? { vertexLine: positive } : { shade: marks?.shade ?? [], line: positive };
  const base = api.boardContent(visible, state, undefined, undefined, trial);
  // For dense exclusions, inspect all of one point's decisions by picking
  // it. Filling every possible segment with a cross hides the solution.
  const full = line.every((n, i) => n !== null || fixed[i] !== null) && line.some(n => n === 1);
  const limit = domain?.ends.length ?? problem.vertexClues.items.length;
  const sparse = !full && line.filter(n => n === 0).length <= Math.max(8, limit);
  let overlay = '';
  let exclusions = '';
  let protectedLines = '';
  line.forEach((mark, i) => {
    const n = hidden ? mark : fixed[i] === 1 ? 1 : mark;
    if (n == null || (!sparse && (!hidden || n === 0))) return;
    const [a, b] = pairs[i];
    const [x, y] = api.center(board, a, vertex);
    const [u, v] = api.center(board, b, vertex);
    const color = trialClass(trial?.levels[layer]?.[i]);
    if (n) {
      const coords = `x1="${x}" y1="${y}" x2="${u}" y2="${v}"`;
      if (hidden) overlay += `<g class="${color ? 'trial-stroke' + color : ''}"><line class="trail" ${coords}/></g>`;
      if (sparse) protectedLines += `<line ${coords}/>`;
      return;
    }
    // The middle of a segment can coincide with a third clue. Place a
    // small directional dash and cross just outside the first endpoint.
    const length = Math.hypot(u - x, v - y);
    const dx = (u - x) / length, dy = (v - y) / length;
    const at = Math.min(22, length * 0.45);
    const path = `M${-6 * dx} ${-6 * dy}L${6 * dx} ${6 * dy}M-3 -3l6 6m0 -6l-6 6`;
    exclusions += `<g transform="translate(${x + at * dx} ${y + at * dy})" class="kit-point-cross${color}"` +
      ` color="var(--board-mark)" fill="none" stroke-linecap="round">` +
      `<path d="${path}" stroke="white" stroke-width="4"/><path d="${path}" stroke="currentColor" stroke-width="2"/></g>`;
  });
  // Collinear segments with different endpoints can share the same ink.
  // Never paint an exclusion on a positive line, even during partial play.
  if (exclusions && protectedLines) {
    const mask = '<defs><mask id="point-clear"><rect width="100%" height="100%" fill="white"/>' +
      '<g stroke="black" stroke-width="13" stroke-linecap="round">' + protectedLines + '</g></mask></defs>';
    exclusions = mask + '<g mask="url(#point-clear)">' + exclusions + '</g>';
  }
  return base + overlay + exclusions;
}

/** A cross at the middle of a diagonal can hide a letter, shape or station.
 * Offset it towards a vertex, using the current board's projected centers.
 * Keep ordinary empty edge midpoints unless an edge can also carry a clue. */
export function diagonalVertices(view: InputView, board: BoardWithGenre, state: Answers,
  trial?: { levels: Record<string, number[]> }) {
  const { api, mapping } = view;
  const line = state.vertexLine ?? [];
  const base = api.boardContent(board, { vertexLine: line.map(n => n === 0 ? null : n) }, undefined, undefined, trial);
  if (!line.includes(0)) return base;
  const targets = mapping.answer('vertexLine');
  const vertices = mapping.problem.vertexClues.index.vertex;
  const edgeMarks = board.edgeClues?.some(c => c !== null) || board.outside?.some(c => c !== null);
  let marks = '';
  line.forEach((n, i) => {
    if (n !== 0) return;
    const { id, peer } = targets.items[i];
    const a = vertices.get(id), b = peer === undefined ? undefined : vertices.get(peer);
    if (a === undefined || b === undefined) throw Error('Missing diagonal endpoints');
    const [x, y] = api.center(board, a, true);
    const [u, v] = api.center(board, b, true);
    const offset = edgeMarks || (x !== u && y !== v);
    const reverse = board.vertexClues?.[a] != null && board.vertexClues[b] == null;
    const t = offset ? (reverse ? 0.76 : 0.24) : 0.5;
    const mark = `M${x + t * (u - x) - 2.6} ${y + t * (v - y) - 2.6}l5.2 5.2m0 -5.2l-5.2 5.2`;
    const color = trialClass(trial?.levels.vertexLine[i]);
    marks += `<g class="kit-vertex-cross${color}" color="var(--board-mark)" fill="none" stroke-linecap="round">` +
      `<path d="${mark}" stroke="white" stroke-width="3.5"/><path d="${mark}" stroke="currentColor" stroke-width="2"/></g>`;
  });
  return base + marks;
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

/** An explicit absence belongs to one layer. In particular a fixed zero
 * in Balloon Box must not add a cross on the other editable layer. */
export function mixedEdges(view: InputView, board: BoardWithGenre, state: Answers, marks?: Answers,
  trial?: { levels: Record<string, number[]> }) {
  const { api } = view;
  const split = view.spec.layers.includes('line') && view.spec.layers.includes('border');
  const drawing = { ...state };
  const positive = (layer: string) => state[layer]?.map(v => v === 0 ? null : v) ?? [];
  if (split) {
    drawing.line = positive('line');
    drawing.border = positive('border');
  }
  if (view.spec.layers.includes('value')) drawing.value = positive('value');
  let art = api.boardContent(board, drawing, undefined, undefined, trial);
  if (!marks) return art;
  marks.value?.forEach((n, i) => {
    if (n !== 0) return;
    const [x, y] = api.center(board, i);
    const color = trialClass(trial?.levels.value[i]);
    art += `<circle class="kit-explicit-dot${color}" cx="${x - 14}" cy="${y + 14}" r="3.5"/>`;
  });
  if (!split) return art;
  for (const layout of view.answer.layers) {
    const { layer } = layout;
    if (layer === 'value' || !marks[layer]?.includes(0)) continue;
    // Use the live center-to-center or vertex-to-vertex segment. Keep a
    // path cross and a wall cross on different arms at the same midpoint.
    for (const { slot, ends, point } of sites(view, undefined, false, layout)) {
      if (marks[layer][slot] !== 0) continue;
      if (!ends) throw Error('Missing edge endpoints');
      const x = point[0] - Math.abs(ends[0][0] - ends[1][0]) / 4;
      const y = point[1] - Math.abs(ends[0][1] - ends[1][1]) / 4;
      const color = trialClass(trial?.levels[layer][slot]);
      const cross = `M${x - 3.5} ${y - 3.5}l7 7m0 -7l-7 7`;
      art += `<g class="kit-no-${layer}${color}" stroke-linecap="round" fill="none">` +
        `<path d="${cross}" stroke="white" stroke-width="4.5"/><path d="${cross}" stroke="currentColor" stroke-width="2.4"/></g>`;
    }
  }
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
