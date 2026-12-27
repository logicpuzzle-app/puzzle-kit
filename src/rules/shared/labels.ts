import { sampleData, type BoardWithGenre, type InputModule } from '../../rule-kit/shared/profile';
import type { InstalledProgram } from '../../rule-kit/runtime';
import { answerEnglish } from '../../rule-kit/shared/tools';

const fruits: Record<string, string> = {
  apple: 'りんご', banana: 'バナナ', blackberry: 'ブラックベリー', cherry: 'さくらんぼ',
  coconut: 'ココナッツ', date: 'ナツメヤシ', grape: 'ぶどう', honeyberry: 'ハスカップ',
  lemon: 'レモン', lime: 'ライム', melon: 'メロン', pear: '洋なし', starfruit: 'スターフルーツ',
  tangerine: 'みかん', watermelon: 'すいか',
};

const words: Record<string, string> = {
  region: 'Region border', unused: 'Blocked cell', question: '?', 'arrow-unknown': 'Arrow with ?',
  'number-zero': 'Number (0 allowed)', 'edge-number-zero': 'Edge number (0 allowed)',
  'vertex-number-zero': 'Vertex number (0 allowed)', 'outside-number-zero': 'Outside number (0 allowed)',
  'signed-number': 'Signed number', 'outside-pole-counts': 'Pole counts', 'arrow-number': 'Numbered arrow',
  'outside-track-counts': 'Track counts', 'goal-count': 'Goal count', 'side-count': 'Side count',
  'outside-letter': 'Outside letter', 'outside-digit-sums': 'Digit sums', 'outside-stream-runs': 'Run lengths',
  'path-offset': 'Arrow and distance', 'depth-count': 'Count', 'diagonal-count': 'Arrow and count',
  'outside-in': 'Entrance', 'outside-out': 'Exit', 'edge-wall': 'Wall', 'edge-rope': 'Rope',
  'sum-dots': 'Sum and dots', 'arrow-u': '↑', 'arrow-r': '→', 'arrow-d': '↓', 'arrow-l': '←',
  ne: '↗', se: '↘', sw: '↙', nw: '↖', 'total:?': 'Unknown total', 'dry-total:?': 'Unknown dry total',
};

function englishName(key: string) {
  if (Object.hasOwn(words, key)) return words[key];
  const directional = /^(pipe|near|bend)-([urdl]+)$/.exec(key);
  if (directional) {
    const arrows: Record<string, string> = { u: '↑', r: '→', d: '↓', l: '←' };
    const name = { pipe: 'Pipe', near: 'Nearest', bend: 'Bend' }[directional[1]];
    return name + ' ' + Array.from(directional[2], d => arrows[d]).join('');
  }
  return key[0].toUpperCase() + key.slice(1).replace(/[-:]/g, ' ');
}

export function toolName(api: InputModule, board: BoardWithGenre, key: string, en: boolean) {
  if (en) return englishName(key);
  const name = api.clueLabel({ id: board.genre }, key, board);
  return Object.hasOwn(fruits, name) ? fruits[name] : name;
}

export function installedLabels(program: InstalledProgram | undefined, english: boolean) {
  const api = program?.inputs, spec = program?.board?.shared, sample = program?.board?.sample;
  if (!api || !spec || !sample) return;
  const board = { ...sampleData(sample), genre: spec.genre };
  const options = api.genreOptions(board.genre, board);
  const values = options.tools?.[spec.layer as keyof typeof options.tools];
  const choices = typeof values === 'function' ? values(board) : values;
  return {
    clue: (key: string) => toolName(api, board, key, english),
    answer: choices?.map(([, name]) => english ? answerEnglish(name) : name).join(' / '),
  };
}
