export * from './TextSymbolComponents';

// Symbol to Unicode character mapping for symbols that are best rendered as text
export const UNICODE_SYMBOLS: Record<string, string> = {
  // Arrows
  'arrow-up': '↑',
  'arrow-down': '↓',
  'arrow-left': '←',
  'arrow-right': '→',
  'arrow-ne': '↗',
  'arrow-se': '↘',
  'arrow-sw': '↙',
  'arrow-nw': '↖',
  'arrow-double-h': '↔',
  'arrow-double-v': '↕',
  'arrow-thick-up': '⬆',
  'arrow-thick-down': '⬇',
  'arrow-thick-left': '⬅',
  'arrow-thick-right': '➡',
  // Inequality
  'lt': '<',
  'gt': '>',
  'le': '≤',
  'ge': '≥',
  'eq': '=',
  'ne': '≠',
  'caret-up': '∧',
  'caret-down': '∨',
  // Special
  'sun': '☀',
  'moon': '☾',
  'cloud': '☁',
  'heart': '♥',
  'heart-empty': '♡',
  'spade': '♠',
  'spade-empty': '♤',
  'club': '♣',
  'club-empty': '♧',
  'diamond-card': '♦',
  'diamond-card-empty': '♢',
  'music': '♪',
  'flag': '⚑',
  // mine and bulb are rendered as SVG components
  // Marks
  'question': '?',
  'exclamation': '!',
};
