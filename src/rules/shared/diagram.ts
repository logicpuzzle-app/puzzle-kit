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
.trial-dots :is(line,path,polyline) { stroke:currentColor;stroke-width:3;stroke-dasharray:1 6 }
.trial-symbol :is(g,path,line,rect,polygon,circle,ellipse) { stroke:currentColor;stroke-width:3 }
.trial-symbol text { paint-order:stroke fill;stroke:white;stroke-width:1 }
.target.yellow + text,.target.cyan + text { fill:var(--board-ink) }
`;

export function diagram(content: string, box = '0 0 48 48') {
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}"><style>${ink}</style>${content}</svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
}
