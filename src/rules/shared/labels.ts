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
  'split-counts': 'Down and across', 'outside-runs': 'Outside run lengths', 'neighbor-count': 'Adjacent arrows',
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

// The same stamp may represent a wall, a tile boundary, or a required
// contact. Keep the meaning printed by the installed editor in each view.
const clueNames: Record<string, string> = {
  '白丸 ○': 'Hollow circle ○', '黒丸 ●': 'Filled circle ●',
  '線が越えられない壁': 'Wall', '接する辺': 'Required contact', '見本番号': 'Figure number',
  '四角のあるマス': 'Given square', '四角を置けないマス': 'No square',
  '部屋の面積': 'Room area', '畳の長さ': 'Mat length', '野菜の文字': 'Vegetable letter',
  '広さを指定しない区画': 'Unknown area', '区画の空きマス数': 'Empty cells in plot',
  '周囲の連続マス数': 'Run lengths', '曲がり角の数': 'Bends', '行・列の部屋数': 'Room count',
  '交差点の白丸': 'Junction', '三本が集まる黒丸': 'Three-way junction',
  '四本が集まる白丸': 'Four-way junction', '最も手前の直線のマス数': 'First straight length',
  '支える三角': 'Support triangle', '数字のない丸': 'Unnumbered circle',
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
  const name = api.clueLabel({ id: board.genre }, key, board);
  if (en) return Object.hasOwn(clueNames, name) ? clueNames[name] : englishName(key);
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
