/** Lexical checks for the most common mistakes. The caller separately
 * tests lookup semantics, board changes and legacy round trips. */
const allocation = [
  /(?:cell|vertex|hex|tri|pyr|edge-[hv])-\$\{/,
  /['"](?:cell|vertex|hex|tri|pyr|edge-[hv])-['"]\s*\+(?!\s*uuid\(\))/,
];
const positional = [
  /\b(?:id|cellId|vertexId|edgeId|lineId|symbolId|specialId)\s*\??\.localeCompare\s*\(/,
  /\b(?:isGridModeId|isTopologyModeId|parseLineId|(?:make|parse|get)(?:Grid|Hex|Tri|Pyramid)?(?:Cell|Vertex|Edge[HV]?)Id)\s*\(/,
  /(?:\.startsWith\(\s*['"]|\.match\(\/|\^)(?:cell|vertex|edge|hex|tri|pyr)-/,
  /\b(?:cellId|edgeId|vertexId|fromId|toId|startId|endId|(?:cell|vertex|edge)\??\.id)\s*\??\.(?:startsWith|endsWith|includes|indexOf|charAt|split|slice|match|substring|trim|replace)\s*\(/,
  /\b(?:id|key)\s*\??\.split\(\s*['"]-['"]\s*\)/,
  /\b(?:parseInt|parseFloat|Number|BigInt)\s*\(\s*(?:[\w.]+\??\.)?(?:cellId|edgeId|vertexId|(?:cell|vertex|edge)\??\.id)\b/,
  /\b(?:cellId|edgeId|vertexId|(?:cell|vertex|edge)\??\.id)\s*(?:[%*]|\/(?![/*])|>>|<<|-\s*\d)/,
];
const consumer = [...allocation, ...positional];

export function risks(source: string, factory = false) {
  const forbidden = factory ? positional : consumer;
  return source.split('\n').flatMap((line, index) => {
    const code = line.trim();
    if (code.startsWith('//') || code.startsWith('*')) return [];
    return forbidden.some(pattern => pattern.test(code)) ? [index + 1] : [];
  });
}
