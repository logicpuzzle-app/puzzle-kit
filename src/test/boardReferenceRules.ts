/** Guard common regressions in board consumers. The legacy API definitions
 * and allocating factories have their own round-trip and identity tests. */
export function risks(source: string) {
  const forbidden = [
    /(?:cell|vertex|hex|tri|pyr|edge-[hv])-\$\{/,
    /\b(?:isGridModeId|isTopologyModeId|parseLineId|(?:make|parse|get)(?:Grid|Hex|Tri|Pyramid)?(?:Cell|Vertex|Edge[HV]?)Id)\s*\(/,
    /(?:\.startsWith\(\s*['"]|\.match\(\/|\^)(?:cell|vertex|edge|hex|tri|pyr)-/,
    /\b(?:cellId|edgeId|vertexId|startId|endId|fromId|toId)\s*\??\.(?:split|slice|match|substring|trim|replace)\s*\(/,
    /\b(?:parseInt|Number)\(\s*(?:[\w.]+\.)?(?:cellId|edgeId|vertexId)\b/,
  ];
  return source.split('\n').flatMap((line, index) => {
    const code = line.trim();
    if (code.startsWith('//') || code.startsWith('*')) return [];
    return forbidden.some(pattern => pattern.test(code)) ? [index + 1] : [];
  });
}
