import { sampleData, type BoardWithGenre, type InputModule } from '../../rule-kit/shared/profile';
import type { InstalledProgram } from '../../rule-kit/runtime';
import { answerEnglish, locationOf } from '../../rule-kit/shared/tools';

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
  'outside-run-sums': 'Run sums or ?', 'outside-sum': 'Outside sum',
  'outside-letter': 'Outside letter', 'outside-digit-sums': 'Digit sums', 'outside-stream-runs': 'Run lengths',
  'path-offset': 'Arrow and distance', 'depth-count': 'Count', 'diagonal-count': 'Arrow and count',
  'outside-in': 'Entrance', 'outside-out': 'Exit', 'edge-wall': 'Wall', 'edge-rope': 'Rope',
  'edge-dozen': 'Sum of 12', 'edge-hex-count': 'Diagonal count on both sides',
  'diag-02': 'Top to lower right', 'diag-03': 'Top to bottom', 'diag-04': 'Top to lower left',
  'diag-13': 'Upper right to bottom', 'diag-14': 'Upper right to lower left', 'diag-15': 'Upper right to upper left',
  'diag-24': 'Lower right to lower left', 'diag-25': 'Lower right to upper left', 'diag-35': 'Bottom to upper left',
  'sum-dots': 'Sum and dots', 'arrow-u': '↑', 'arrow-r': '→', 'arrow-d': '↓', 'arrow-l': '←',
  ne: '↗', se: '↘', sw: '↙', nw: '↖', 'total:?': 'Unknown total', 'dry-total:?': 'Unknown dry total',
};

// The same stamp may represent a wall, a tile boundary, or a required
// contact. Keep the meaning printed by the installed editor in each view.
const clueNames: Record<string, string> = {
  接する黒れんがの数: 'Adjacent shaded bricks',
  右向き: 'East →', 右下向き: 'Southeast ↘', 左下向き: 'Southwest ↙', 左向き: 'West ←', 左上向き: 'Northwest ↖', 右上向き: 'Northeast ↗',
  '白い歯車（時計回り）': 'White gear (clockwise)', '黒い歯車（反時計回り）': 'Black gear (counterclockwise)',
  軸の丸: 'Shaft circle', '×（矢印を置けない）': 'No arrow ×', '出発 S': 'Start S',
  '黄・ゆるい曲がり': 'Yellow (gentle turn)', '橙・急な曲がり': 'Orange (sharp turn)',
  '六角形（ブーバ）': 'Hexagon (Bouba)', '三角形（キキ）': 'Triangle (Kiki)', 'ひし形（どちらかの輪）': 'Diamond (either loop)',
  木の根元: 'Tree base', 星: 'Star', '赤の飾り（曲がる）': 'Red ornament (turn)', '青の飾り（直進）': 'Blue ornament (straight)',
  '白（3色）': 'White (all three colors)',
  格子点の曲がり回数: 'Turn count', '通過禁止の×': 'Blocked ×', '格子点の通過禁止の×': 'Blocked vertex ×',
  '辺の通過禁止の×': 'Blocked edge ×', '外枠の通過禁止の×': 'Blocked frame ×', '輪の外の×': 'Outside the loop ×',
  格子点のねぐらの候補の木: 'Roost tree', 格子点の虫: 'Bug', 猫: 'Cat',
  正方形: 'Square', '長方形（正方形を除く）': 'Non-square rectangle', 三角形: 'Triangle', 台形: 'Trapezoid',
  格子点の丸駅: 'Vertex station', 格子点の三角駅: 'Turning station', 丸駅: 'Cell station',
  辺の丸駅: 'Edge station', 外枠の丸駅: 'Frame station', '公園（全体）': 'Park',
  '公園（左上）': 'Park ↖', '公園（右上）': 'Park ↗', '公園（右下）': 'Park ↘', '公園（左下）': 'Park ↙',
  格子点のとげの花: 'Flower', 格子点の分岐点: 'Branch point', 格子点の岩: 'Rock',
  灰色のマス: 'Ice', 灰色のマスに黒丸: 'Black circle on ice', 灰色のマスに白丸: 'White circle on ice',
  '緑（必ず通る）': 'Green (required)', '赤（通れない）': 'Red (blocked)', '線の間の角度（1〜4）': 'Angle (1–4)',
  '横 H': 'Horizontal H', '縦 V': 'Vertical V', '斜め D': 'Diagonal D',
  高さつきの旗: 'Flag with height', 高さ不明の旗: 'Flag of unknown height', 岩: 'Rock', はしご: 'Ladder',
  手数つきナイト: 'Knight with move count', ナイト: 'Knight', 通れないマス: 'Blocked cell',
  '出発点 S': 'Start S', '始点 S': 'Start S', '終点 F': 'Finish F',
  マスの間の点線: 'Dotted divider', 外枠の開口: 'Opening in the frame', 部屋のピン数: 'Pins in the room',
  格子点の黄: 'Yellow vertex', 格子点のマゼンタ: 'Magenta vertex', 格子点のシアン: 'Cyan vertex',
  格子点の赤: 'Red vertex', 格子点の緑: 'Green vertex', 格子点の青: 'Blue vertex',
  面積: 'Area', 囲みの数: 'Enclosures', 直線の長さ: 'Straight length', 長さを示さない矢印: 'Arrow with unknown length',
  触れるひし形の数: 'Touching diamonds', 灰色マス: 'Gray cell',
  '近・上': 'Nearest ↑', '近・右': 'Nearest →', '近・下': 'Nearest ↓', '近・左': 'Nearest ←',
  '遠・上': 'Farthest ↑', '遠・右': 'Farthest →', '遠・下': 'Farthest ↓', '遠・左': 'Farthest ←',
  格子点の数字: 'Number at vertex', 長さ不明の端: 'Endpoint with unknown length', 四辺の線の数: 'Lines on four sides',
  '羊（内側）': 'Sheep (inside)', '狼（外側）': 'Wolf (outside)',
  '白 ×': 'White ×', 'シアン C': 'Cyan C', 'マゼンタ M': 'Magenta M', '青 CM': 'Blue CM',
  '黄 Y': 'Yellow Y', '緑 CY': 'Green CY', '赤 MY': 'Red MY', '黒 CMY': 'Black CMY',
  '外周の文字と反射回数': 'Letter and reflections', '格子点の本数': 'Lines at vertex', 輪: 'Loop', 切: 'Cut',
  丸数字: 'Circled number', '丸の？': 'Circled ?', '領域に入る数字': 'Region number',
  '＼の境界': '＼ boundary', '／の境界': '／ boundary', '縦横の連結線': 'Orthogonal link',
  '＼の連結線': '＼ link', '／の連結線': '／ link', '交差する連結線': 'Crossing links',
  '↑の方向に交点が一つ以上': '↑ At least one crossing', '↓の方向に交点が一つ以上': '↓ At least one crossing',
  '→の方向に交点が一つ以上': '→ At least one crossing', '←の方向に交点が一つ以上': '← At least one crossing',
  '高さが変わる辺': 'Change of height', '辺の平均（整数部分）': 'Edge average (integer part)', 'マスの高さ': 'Height',
  '島の橋の本数': 'Bridge count', '橋の本数が不明な島': 'Island with unknown count', 火: 'Fire',
  '風船のマス': 'Balloon cell', '風船の面積': 'Balloon area', '面積を示さないひもの端': 'String end without area',
  '軸の長さ': 'Pencil length', '長さを示さない軸': 'Pencil without length',
  '上向きの芯': 'Tip up', '右向きの芯': 'Tip right', '下向きの芯': 'Tip down', '左向きの芯': 'Tip left',
  '花（枝先）': 'Flower (tip)', '実（直線）': 'Fruit (straight)', 'ハチドリ（曲がり角）': 'Hummingbird (bend)',
  'スライボン（三つまた）': 'Slybon (junction)', 丸の見通し: 'Circle with sight count',
  '部屋の黒マス数 ?': 'Unknown room count', 数字のない矢印マス: 'Unnumbered arrow cell', '矢印付きの？': 'Arrow with ?',
  方向付きの文字: 'Letters with arrow', ピースの境界: 'Piece boundary', ピースのつなぎ目: 'Piece connection',
  数字入りの灰マス: 'Numbered gray cell', 灰マス: 'Gray cell',
  ドミノの向きの黒マス数: 'Shaded cells along the domino', 個数を示さないマス: 'Unnumbered clue',
  接する黒マスの数: 'Touching shaded cells', 格子点の領域数: 'Regions at a vertex', '列・行の基地数': 'Bases in a column or row',
  '白丸 ○': 'Hollow circle ○', '黒丸 ●': 'Filled circle ●',
  '線が越えられない壁': 'Wall', '接する辺': 'Required contact', '見本番号': 'Figure number',
  '四角のあるマス': 'Given square', '四角を置けないマス': 'No square',
  '部屋の面積': 'Room area', '畳の長さ': 'Mat length', '野菜の文字': 'Vegetable letter',
  '広さを指定しない区画': 'Unknown area', '区画の空きマス数': 'Empty cells in plot',
  '周囲の連続マス数': 'Run lengths', '曲がり角の数': 'Bends', '行・列の部屋数': 'Room count',
  '交差点の白丸': 'Junction', '三本が集まる黒丸': 'Three-way junction',
  '四本が集まる白丸': 'Four-way junction', '最も手前の直線のマス数': 'First straight length',
  白丸: 'White circle', 黒丸: 'Black circle', 灰丸: 'Gray circle', 黒マス: 'Black cell',
  明のマス数: 'Light cell count', 暗のマス数: 'Dark cell count', 隣の丸の数: 'Adjacent circles',
  数字のない障害マス: 'Unnumbered block', 個数を指定しないヒント: 'Unknown count',
  '黒丸（2倍）': 'Double black circle', 辺の灰丸: 'Gray edge circle', 辺の白点: 'White edge dot',
  格子点の黒丸: 'Black vertex circle', 格子点の灰丸: 'Gray vertex circle', '矢印数字': 'Number with arrow',
  部屋の黒マス数: 'Shaded cells in room', 黒マス数を指定しない部屋: 'Unknown room count',
  行か列の黒マス数: 'Shaded cells in row or column', 星から出る線の数: 'Lines from star',
  本数を指定しない部屋: 'Unknown line count', 障害マス: 'Block', '×（滑走を止めない）': '× (keep skating)',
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

// Area clues and forbidden crossings in Barbed Wire share stamp names
// with counts and junctions in other programs. Label both the symbol and
// its actual location instead of borrowing the other rule's meaning.
function vertexLabel(id: string, key: string, en: boolean) {
  if (en && id === 'kouchoku') return key === 'vertex-dot' ? 'Unlettered dot' : 'Lettered dot';
  if (en && id === 'unparalleled' && key === 'vertex-dot') return 'Loop vertex';
  if (en && id === 'oddstitch') {
    if (key === 'side-count') return 'Visited corners';
    if (key === 'sum-arrow') return 'Crossings along arrow';
  }
  if (en && id === 'taj-mahal') {
    const place = locationOf(key) === 'vertexClues' ? 'At vertex' : 'At cell center';
    return place + (key.endsWith('neighbor-count') ? ' · touching squares' : ' · circle');
  }
  if (en && id === 'untangram') {
    const stamp = /^(triangle|square|rectangle|rhombus|parallelogram|trapezoid|quadrilateral)-([0-4])$/.exec(key);
    if (stamp) return englishName(stamp[1]) + ' · ' + stamp[2] + (stamp[2] === '1' ? ' slanted side' : ' slanted sides');
  }
  if (id === 'subwhirl' && key === 'vertex-question') return en ? 'Unknown turns' : '格子点の曲がり回数（？）';
  if (id !== 'barbed-wire') return;
  const field = locationOf(key);
  const place: Record<string, string> = en
    ? { cells: 'Cell', vertexClues: 'Vertex', edgeClues: 'Edge', outside: 'Frame' }
    : { cells: 'マスの', vertexClues: '格子点の', edgeClues: '辺の', outside: '外枠の' };
  const mark: Record<string, string> = en
    ? { number: 'area', letter: 'letter', question: '?', white: 'white circle', black: 'black circle', cross: 'blocked ×' }
    : { number: '面積', letter: '文字', question: '？', white: '白丸', black: '黒丸', cross: '通過禁止の×' };
  const name = key.replace(/^(vertex|edge|outside)-/, '');
  if (Object.hasOwn(place, field) && Object.hasOwn(mark, name))
    return place[field] + (en ? ' ' : '') + mark[name];
}

export function toolName(api: InputModule, board: BoardWithGenre, key: string, en: boolean) {
  if (en && board.genre === 'falling-letters' && (key === 'black' || key === 'white'))
    return key === 'black' ? 'Fixed black' : 'Fixed white';
  if (board.genre === 'tachiawase-block' && en) return key === 'area-total' ? 'Block area' : 'Unknown area (?)';
  if (board.genre === 'ququ' && en) return key === 'number' ? 'Triangle area' : 'Unknown area (?)';
  const special = vertexLabel(board.genre, key, en);
  if (special) return special;
  const name = api.clueLabel({ id: board.genre }, key, board);
  if (en) return Object.hasOwn(clueNames, name) ? clueNames[name] : englishName(key);
  return Object.hasOwn(fruits, name) ? fruits[name] : name;
}

export function installedLabels(program: InstalledProgram | undefined, english: boolean) {
  const api = program?.inputs, spec = program?.board?.shared, sample = program?.board?.sample;
  if (!api || !spec || !sample) return;
  const board = { ...sampleData(sample), genre: spec.genre };
  const options = api.genreOptions(board.genre, board);
  return {
    clue: (key: string) => toolName(api, board, key, english),
    answer(key: string) {
      const layer = spec.layers.find(name => name === key);
      if (!layer) return;
      const values = options.tools?.[layer];
      const choices = typeof values === 'function' ? values(board) : values;
      if (choices) return choices.map(([, name]) => english ? answerEnglish(name) : name).join(' / ');
      if (spec.layers.length < 2) return;
      if (layer === 'value') return options.zeroIsNumber ? (english ? 'Number including 0' : '数字（0を含む）') :
        (english ? 'Number / Blank' : '数字 / 空き');
      if (layer === 'border') return english ? 'Border / ×' : '境界線 / ×';
      return layer === 'shade'
        ? (english ? 'Shade / White dot' : '黒く塗る / 白い点') : (english ? 'Line / ×' : '線 / ×');
    },
  };
}
