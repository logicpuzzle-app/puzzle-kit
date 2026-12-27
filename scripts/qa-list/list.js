(() => {
  'use strict';
  const data = window.PUZZLE_QA;
  const get = id => document.getElementById(id);
  const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
  const groups = { feature: data.features, standard: data.presets };
  if (data.packs) Object.assign(groups, { pack: data.packs.samples, catalog: data.packs.catalog });
  const screens = data.packs?.workbenches;
  if (screens) groups.dedicated = screens;
  const all = Object.values(groups).flat();
  const issueRows = data.features.filter(item => item.status !== '合格');
  const newRows = data.presets.filter(item => item.recent);
  const fmt = number => number.toLocaleString('ja-JP');
  const date = time => new Intl.DateTimeFormat('ja-JP', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Tokyo',
  }).format(new Date(time));
  const anchor = item => item.type + '/' + (item.type === 'standard' ? item.pid : item.key || item.code);
  const find = () => all.find(item => anchor(item) === location.hash.slice(1));
  const first = data.presets.find(item => item.pid === 'sudoku') ?? data.presets[0];
  let selected = find() ?? first;
  let mode = selected.type;
  let device = 'ja', pair = 'boards', active = [];
  const search = get('search'), filter = get('filter');
  const tabTypes = { feature: '機能一覧', standard: '標準パズル' };
  let initialCheck = false;
  let packCompare = 'boards';
  if (data.packs) {
    tabTypes.pack = '追加例題';
    if (screens) {
      tabTypes.dedicated = '専用画面';
      get('tabs').classList.add('full');
      get('metrics').classList.add('full');
    }
    tabTypes.catalog = '対応表';
    get('tabs').classList.add('extended');
  }
  const compare = { boards: '問題と正答', edit: '変更前後', check: '判定画面', sdk: '自動解答' };
  const views = { ja: 'PC 日本語', en: 'スマホ 英語' };
  const states = { input: '入力した問題', answer: '正答', changed: '1か所変更', solver: '自動解答の表示',
    'answer-check': '正答の判定', 'changed-check': '変更例の判定' };
  const pairs = { boards: ['input', 'answer'], edit: ['answer', 'changed'],
    check: ['answer-check', 'changed-check'], sdk: ['input', 'solver'] };
  const keys = (obj, attr, current) => Object.entries(obj).map(([key, label]) =>
    '<button data-' + attr + '="' + key + '" aria-pressed="' + (key === current) + '">' + esc(label) + '</button>').join('');
  const tag = (label, style = '') => '<span class="tag ' + style + '">' + esc(label) + '</span>';
  const link = (file, label, name) => '<a class="link" href="' + esc(file) + '" download="' + esc(name) + '">' + esc(label) + '</a>';
  function metric(id, title, content, subtitle, warn = false) {
    return '<button class="metric' + (warn ? ' alert' : '') + '" data-show="' + id + '"><span>' + title +
      '<small>' + subtitle + '</small></span><strong>' + content + '</strong></button>';
  }
  function renderMetrics() {
    get('version').textContent = date(data.finished) + '　' + data.kit.slice(0, 8);
    get('metrics').innerHTML =
      metric('feature', '共通機能', data.features.length + '件', '操作手順と検証結果') +
      metric('standard', '標準例題', data.presets.length + '種', '日本語PCと英語スマホ') +
      (data.packs ? metric('pack', '追加パック', data.packs.samples.length + '問', 'Engine・Tapa・分岐') :
        metric('undecided', '変更後に未確定', data.presets.filter(r => r.changed.undecided).length + '件', '未入力に戻る例題')) +
      (screens ? metric('dedicated', '専用画面', screens.length + '問', '初期判定と解析') +
        metric('catalog', '対応表', groups.catalog.length + '件', 'ルールと検証先') : '') +
      metric('issue', '要修正', issueRows.length + '件', '共通機能で見つかった問題', issueRows.length > 0);
  }
  const isPuzzle = () => mode === 'standard';
  const base = () => groups[mode];
  function options() {
    get('tabs').innerHTML = keys(tabTypes, 'tab', mode);
    const options = [['', 'すべて']];
    if (isPuzzle()) {
      if (newRows.length) options.push(['recent', '前版から追加した' + newRows.length + '種']);
      options.push(['undecided', '変更後に未確定'], ['incorrect', '変更後に不正解']);
    } else if (mode === 'feature') options.push(['issue', '要修正のみ']);
    else if (mode === 'catalog') {
      options.push(['tested', '追加例題あり']);
      if (screens) options.push(['screens', '専用画面で検証済み']);
    } else if (mode === 'dedicated') {
      options.push(['initial', '初期状態で正解'], ['unsolved', '入力が必要'], ['violation', '初期状態で違反あり']);
    }
    if (mode !== 'dedicated') {
      for (const group of new Set(base().map(item => item.group))) options.push(['g-' + group, group]);
    }
    filter.innerHTML = options.map(([value, label]) => '<option value="' + esc(value) + '">' + esc(label) + '</option>').join('');
  }
  const normalize = text => text.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,
    ch => String.fromCharCode(ch.charCodeAt(0) - 96));
  function matches(item) {
    const query = normalize(search.value.trim());
    const target = normalize([item.code, item.name, item.group, item.pid, item.en, item.genre, item.sdk?.kind,
      item.program, item.parent, item.number && '例題 ' + item.number, item.branch, item.change, item.labels?.join(' '), item.needs?.join(' '),
      item.action, item.actual, item.expected, item.status, item.issue, item.edit, item.runs?.ja?.[1],
      item.rules?.map(r => r.title).join(' '), item.changed?.errors.map(e => e.ja + ' ' + e.failcode).join(' ')].join(' '));
    if (query && !query.split(/\s+/).every(part => target.includes(part))) return false;
    switch (filter.value) {
      case 'initial': return item.initiallySolved;
      case 'violation': return item.initialViolation;
      case 'unsolved': return !item.initiallySolved;
      case 'screens': return !!item.workbenches?.length;
      case 'tested': return !!item.items.length;
      case 'issue': return item.status !== '合格';
      case 'undecided': return item.changed.undecided;
      case 'incorrect': return !item.changed.undecided;
      case 'recent': return item.recent;
      default: return !filter.value || filter.value === 'g-' + item.group;
    }
  }
  function refresh({ reveal = true, replace = false } = {}) {
    active = base().filter(matches);
    get('found').textContent = active.length + ' / ' + base().length + '件';
    if (!active.includes(selected)) { selected = active[0]; replace = true; }
    get('cases').innerHTML = active.map(item => {
      const label = isPuzzle() ? item.code + '　' + item.rows + '×' + item.cols :
        item.code + '　' + (mode === 'dedicated' ? '例題 ' + item.number : item.group);
      const count = (item.items?.length ?? 0) + (item.workbenches?.length ?? 0);
      const flag = mode === 'catalog' ? count ? tag(count + '問') : '' :
        item.initiallySolved ? tag('初期正解') : item.initialViolation ? tag('初期違反') :
        item.status !== '合格' ? '<span class="tail bad">' + esc(item.status) + '</span>' :
        item.recent ? '<span class="tail tag new">追加</span>' :
        item.changed?.undecided ? '<span class="tail tag">未確定</span>' : '';
      return '<a href="#' + anchor(item) + '"' + (item === selected ? ' aria-current="page"' : '') +
        '><span><b>' + esc(item.name) + '</b><small>' + esc(label) + '</small></span>' + flag + '</a>';
    }).join('') || '<p class="empty">該当する項目がありません。</p>';
    if (selected && replace && location.hash !== '#' + anchor(selected)) history.replaceState(null, '', '#' + anchor(selected));
    if (reveal && selected) {
      const list = get('cases'), row = list.querySelector('[aria-current]');
      const top = row.getBoundingClientRect().top - list.getBoundingClientRect().top;
      if (top < 0 || top + row.offsetHeight > list.clientHeight) list.scrollTop += top - list.clientHeight / 3;
    }
    recheck.mark(get('cases'));
    details();
  }
  function figure(file, label, hint, which = '') {
    return '<figure class="' + which + '"><button data-zoom="' + esc(file) + '" aria-label="' + esc(label) +
      'を拡大"><img src="' + esc(file) + '" alt="' + esc(selected.name + ' ' + label) + '"></button>' +
      '<figcaption><span>' + esc(label) + '</span><a href="' + esc(file) +
      '" target="_blank" rel="noopener">' + esc(hint) + '</a></figcaption></figure>';
  }
  const table = rows => '<table class="tbl"><thead><tr><th>操作</th><th>期待結果</th><th>実際の結果</th></tr></thead><tbody>' +
    rows.map(row => '<tr>' + row.map(cell => '<td>' + esc(cell) + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
  const info = items => '<dl class="featureRows">' + items.map(([k, v]) =>
    '<dt>' + k + '</dt><dd>' + esc(v) + '</dd>').join('') + '</dl>';
  const direct = route => data.site ? '<a class="link" target="_blank" rel="noopener" href="' +
    esc(new URL(route, data.site).href) + '">確認用サイトで開く</a>' : '';
  function standard(r) {
    const board = stage => figure(r.path + device + '/' + stage + '.png', states[stage], '原寸表示');
    const labels = r.runs[device];
    const errors = [...new Set(r.changed.errors.map(e => e.ja))];
    const tip = r.changed.undecided ? '最後の解答記号が消えるため「未確定」と表示します。' : '';
    const expected = r.changed.undecided ? '未入力に戻り、正解にならない' : '変更した解答を不正解と判定';
    const emitted = r.sdk.solutions === '1' ? '一意解' : '解答あり';
    return '<div class="cardtop"><div><div class="eyebrow">標準パズル　' + esc(r.code) + '</div><h2>' +
      esc(r.name) + '</h2></div>' + tag('両環境で合格', 'ok') + '</div>' +
      '<div class="tags">' + tag(r.rows + '行 × ' + r.cols + '列') + tag(r.group) +
      (r.recent ? tag('前版から追加', 'new') : '') + esc(r.en === r.name ? r.pid : r.en) + '</div>' +
      '<div class="between compare"><div class="seg">' + keys(compare, 'pair', pair) +
      '</div><div class="seg">' + keys(views, 'view', device) + '</div></div>' +
      '<div class="grid ' + (device === 'en' ? 'phone' : '') + '">' + pairs[pair].map(board).join('') + '</div>' +
      '<div class="actions">' + data.boardFiles.map((key, i) => link(r.path + key + '.json',
        ['問題 JSON', '正答 JSON', '変更例 JSON'][i], r.pid + '-' + key + '.json')).join('') +
      direct('/rules/?source=presets&rule=' + encodeURIComponent(r.code)) + '</div>' +
      '<h3>テスト結果</h3>' +
      table([['問題を開く', 'ヒントを保って作問画面を開く', r.clues + '。再保存後も一致。'],
        ['自動解答', '解答を盤面に表示', 'solver-kit で' + emitted + '。' + r.marks + '。'],
        ['正答を採点', '正解と判定', labels[0] + '　エラー0件'],
        ['1か所変更', expected, labels[1] + '　' + errors[0]]]) +
      '<p class="info"><b>変更内容</b>　' + esc(r.edit) + '。' + tip +
      (errors.length > 1 ? '<br>ほかの結果　' + esc(errors.slice(1).join('　')) : '') + '</p>' +
      '<details open><summary>同じ盤面で再現する</summary><ol><li>ルールデータベースの「標準パズル」で「JSON を開く」を押し、問題のJSONを選択します。</li>' +
      '<li>「作問」で「解く」を押し、解答の表示を確認します。「一覧に戻る」で閉じます。</li>' +
      '<li>正答、変更例の順にそれぞれ「JSON を開く」で読み込み、「解答をチェック」を押します。位置は左上から1行1列で数えます。</li></ol></details>' +
      '<details><summary>判定に使うルール（' + r.rules.length + '件）</summary><ul>' +
      r.rules.map(rule => '<li><b>' + esc(rule.title) + '</b>　' + esc(rule.description) + '</li>').join('') + '</ul></details>' +
      '<details><summary>solver-kit への入力と検証記録</summary><p>例題を解くためにSDKへ渡した文字列です。盤面の再現には上のJSONを使用してください。</p><code class="code">' +
      esc(r.url) + '</code><p>' + esc('solver-kit ' + data.sdk + '　種類 ' + r.sdk.kind + '　エンジン ' + r.sdk.engine +
        '　解答 ' + r.sdk.answerKind + '　代表エラー ' + r.changed.errors[0].failcode) + '</p><div class="actions">' +
      link(r.path + 'check.json', '判定記録', r.pid + '-check.json') +
      link(r.path + 'ja/result.json', 'PCの記録', r.pid + '-pc.json') +
      link(r.path + 'en/result.json', 'スマホの記録', r.pid + '-phone.json') + '</div></details>';
  }
  const fLabels = {
    'thermo.json': 'サーモ', 'arrow.json': '矢印', 'shorter.json': '短縮後', 'cage.json': 'ケージ',
    'boxline.json': 'ボックス線', 'symbols.json': '記号', 'letters.json': '記号と文字', 'empty.json': '削除後',
    'grid-5x7.json': '5行7列', 'grid-rotated.json': '回転後', 'grid-style.json': '罫線の設定',
    'stroke.json': '入力と描画座標',
    'changed.json': '変更例 JSON', 'impossible-url.txt': '解なし例のURL',
    'loop-url.txt': '入力URL', 'solution.pdf': '解答入りPDF', 'problem.svg': '問題SVG',
    'input.json': '入力盤面', 'answer.json': '解答盤面', 'problem.json': '問題盤面', 'settings.json': '設定JSON',
    'share-input.json': '共有前の盤面', 'restored.json': '復元した盤面', 'exception.txt': 'エラー記録',
    'invalid.json': '不正なJSON', 'invalid-version.json': '非対応のJSON', 'sudoku-url.txt': '数独URL',
    'nurikabe-url.txt': 'ぬりかべURL', 'sudoku.json': '数独JSON', 'nurikabe.json': 'ぬりかべJSON',
  };
  function feature(r) {
    const result = r.status === '合格';
    return '<div class="cardtop"><div><div class="eyebrow">' + esc(r.group + '　' + r.code) + '</div><h2>' +
      esc(r.name) + '</h2></div>' + tag(r.status, result ? 'ok' : 'bad') + '</div>' +
      '<div class="tags">' + tag(r.route) + tag(r.view.width + ' × ' + r.view.height) + tag('Chromium') + '</div>' +
      info([['入力と操作', r.action], ['期待結果', r.expected], ['実際の結果', r.actual]]) +
      figure(r.path + r.image, r.code + '　' + r.name, '原寸表示', 'feature') +
      '<div class="actions">' + r.links.map(key => link(r.path + key, fLabels[key] ?? (key.startsWith('outline-') ? '辺とマスの測定結果' : key.startsWith('grid-') ? '盤面 JSON' : key), key)).join('') +
      direct(r.route) + (r.issue ? '<a target="_blank" rel="noopener" class="link" href="https://github.com/logicpuzzle-app/puzzle-kit/issues/' +
      r.issue + '">Issue #' + r.issue + '</a>' : '') + '</div>' +
      (r.links.length ? '<p class="sub">同じ手順で確認できる入力例と出力ファイルです。URLのテキストはコピーして入力してください。</p>' : '');
  }
  const packLookup = new Map(data.packs?.samples.map(r => [r.key, r]));
  const workbenchLookup = new Map(screens?.map(r => [r.key, r]));
  const catalogLookup = new Map(data.packs?.catalog.map(r => [r.key, r]));
  const jump = (item, label) => '<a class="link" href="#' + anchor(item) + '">' + esc(label) + '</a>';
  function pack(r) {
    const source = catalogLookup.get(r.code);
    const name = r.branch ? r.parent + '　' + r.code : r.code;
    const board = ([id, label]) => figure(r.path + id + '.png', label, '原寸表示');
    const stages = packCompare === 'boards' ? [['input', '入力した問題'], ['answer', '正答と判定']] :
      [['answer', '正答と判定'], ['changed', '変更例と判定']];
    return '<div class="cardtop"><div><div class="eyebrow">' + esc(r.group + '　' + name) + '</div><h2>' +
      esc(r.name) + '</h2></div>' + tag('PCで合格', 'ok') + '</div>' +
      '<div class="tags">' + tag(r.rows + '行 × ' + r.cols + '列') + tag('例題 ' + r.number) +
      tag(r.provider === 'tapa' ? 'Tapa' : 'Engine') + esc(r.en === r.name ? '' : r.en) + '</div>' +
      '<div class="between compare"><div class="seg">' +
      keys({ boards: '問題と正答', edit: '正答と変更例' }, 'compare', packCompare) +
      '</div><span class="sub">日本語 PC　Chromium</span></div><div class="grid">' +
      stages.map(board).join('') + '</div><div class="actions">' +
      data.boardFiles.map((stage, i) => link(r.path + stage + '.json',
        ['問題 JSON', '正答 JSON', '変更例 JSON'][i], r.code + '-' + r.number + '-' + stage + '.json')).join('') +
      jump(source, '対応表で見る') + direct('/rules/') + '</div>' +
      '<h3>テスト結果</h3>' +
      table([['問題を開く', '作問モードで盤面を再現', '再保存した問題のデータと設定が一致。'],
        ['正答を開いて解答判定', '正解と判定', r.labels[0]],
        [r.change, '正解と判定しない', r.labels[1]]]) +
      '<details open><summary>同じ盤面で再現する</summary><ol>' +
      '<li>対象パックを導入したKitのルールデータベースを開き、追加パックを含む一覧で「JSON を開く」を押します。</li>' +
      '<li>問題のJSONを開き、ヒントを確認して「一覧に戻る」を押します。</li>' +
      '<li>正答、変更例のJSONを順に開き、それぞれ「解答判定」を押して結果を比較します。</li></ol></details>' +
      '<p class="sub">この例題は追加パックの処理と、Kitでのファイルの再現・判定を確認しました。標準パズルのsolver-kit試験とは別集計です。</p>' +
      '<div class="actions">' + link(r.path + 'result.json', '判定と入力の照合記録', r.key + '.json') + '</div>';
  }
  function dedicated(r) {
    const source = catalogLookup.get(r.code);
    const first = initialCheck ? 'empty' : 'input';
    const title = r.name + '　例題 ' + r.number;
    const special = r.initiallySolved ? '固定の境界だけで正解になります。手入力が必要な例題は同じルールの2問目で確認できます。' :
      r.genre === 'nikakoku' ? '線の端がなく、白丸と黒丸も分かれていないため、入力前は違反が2件表示されます。' : '';
    return '<div class="cardtop"><div><div class="eyebrow">専用画面　' + esc(r.code) + '</div><h2>' +
      esc(title) + '</h2></div>' + tag('PCで合格', 'ok') + '</div>' +
      '<div class="tags">' + tag(r.rows + '行 × ' + r.cols + '列') + tag('Engine') +
      (r.initiallySolved ? tag('初期状態で正解', 'new') : '') + esc(r.en && r.en !== r.name ? r.en : r.genre) + '</div>' +
      '<div class="between compare"><div class="seg">' +
      keys({ board: '入力と解析', verdict: '初期判定と解析' }, 'initial', initialCheck ? 'verdict' : 'board') +
      '</div><span class="sub">日本語 PC　Chromium</span></div>' +
      '<div class="grid">' + figure(r.path + first + '.png', initialCheck ? '入力前の解答チェック' : '例題の初期状態', '原寸表示') +
      figure(r.path + 'analyzed.png', '解析で表示された解答', '原寸表示') + '</div>' +
      '<div class="actions">' + jump(source, '対応表で見る') + direct('/rules/?rule=' + encodeURIComponent(r.code)) +
      (source.workbenches.length > 1 ? source.workbenches.filter(id => id !== r.key).map(id => {
        const item = workbenchLookup.get(id); return jump(item, '例題 ' + item.number + ' を見る');
      }).join('') : '') + '</div>' +
      (special ? '<p>' + esc(special) + '</p>' : '') +
      '<h3>テスト結果</h3>' + table([
        ['例題 ' + r.number + ' を開く', '配布元の同じ番号の問題と一致', '盤面データが一致'],
        ['解答チェック', r.initiallySolved ? '固定の境界で正解' : r.initialViolation ? '初期状態の違反を検出' : '未完成と判定', r.labels[0]],
        ['チェック → 解析', '一意解を表示', r.labels[1]],
        ['解析結果を再判定', '正解で矛盾がない', '正解、矛盾なし（API）'],
      ]) + '<details open><summary>同じ盤面で再現する</summary><ol>' +
      '<li>Engineを導入したKitで追加パックを含むルール一覧を開き、「' + esc(r.name) + '」を選びます。</li>' +
      '<li>「例題」を開き、' + r.number + '問目で何も記入せず「解答チェック」を押します。</li>' +
      '<li>上部の「チェック」に切り替えて「解析」を押し、解答と判定を見比べます。</li></ol></details>' +
      '<h3>専用画面の検証データ</h3><p class="sub">入力には制約・問題・固定記号、解答には解析結果を収録しました。' +
      'これらのJSONはEngineのAPI用です。Kitの「JSON を開く」では使えません。</p>' +
      '<div class="actions">' + ['input', 'answer', 'result'].map((stage, i) => link(r.path + stage + '.json',
        ['入力 JSON', '解答 JSON', '照合記録'][i], r.code + '-' + r.number + '-' + stage + '.json')).join('') + '</div>';
  }
  function catalog(r) {
    const base = r.pid && data.presets.find(p => p.pid === r.pid);
    const label = r.family === 'tapa' ? 'Tapa' : r.family ? 'Engine' : '標準';
    const routes = {
      preset: '標準の操作で開きます。リンク先は追加パックを使わない標準例題の結果です。',
      board: 'Kitの盤面で開きます。下の例題から入力と判定を確認できます。',
      embedded: r.workbenches ? '専用画面の例題で初期判定と解析を確認しました。下のリンクから試験記録を開けます。' : '専用の画面で開きます。Kitの盤面用のJSONによる判定試験には含めていません。',
      manual: 'ルールを参照し、手作業で確認します。この一覧での自動判定はありません。',
    };
    return '<div class="cardtop"><div><div class="eyebrow">対応表　' + esc(r.code) + '</div><h2>' +
      esc(r.name) + '</h2></div>' + tag(r.group) + '</div>' +
      '<div class="tags">' + tag(label) + esc(r.en && r.en !== r.name ? r.en : '') + '</div>' +
      '<p>' + esc(routes[r.route]) + '</p>' +
      info([['プログラム', r.program || '標準の定義のみ'], ['基本例題', fmt(r.examples) + '問'],
        ['Kitで番号指定', r.route === 'board' ? fmt(r.numbered) + '問' : '対象外'], ['分岐例題', fmt(r.branches) + '問'],
        ...(r.needs.length ? [['Kitに移す際の確認点', r.needs.join('、')]] : [])]) +
      (base ? '<h3>標準パズル</h3><div class="actions">' + jump(base, base.name + 'の結果') + '</div>' : '') +
      (r.items.length ? '<h3>追加パックで検証した例題（' + r.items.length + '問）</h3><div class="actions">' +
        r.items.map(key => { const item = packLookup.get(key); return jump(item, item.branch ? item.name : '基本例題 ' + item.number); }).join('') +
        '</div>' : '') +
      (r.workbenches?.length ? '<h3>専用画面で検証した例題</h3><div class="actions">' +
        r.workbenches.map(id => { const item = workbenchLookup.get(id); return jump(item, '例題 ' + item.number); }).join('') +
        '</div>' : '') +
      '<div class="actions">' + direct('/rules/?rule=' + encodeURIComponent(r.key)) + '</div>' +
      '<p class="sub">標準と追加パックを合わせて開いた場合の一覧です。収録数と実際に試験した件数は異なります。対応表の行は合格件数に含めません。</p>';
  }
  function packScope() {
    if (!data.packs) return '';
    const { menu, samples, counts, manifests } = data.packs;
    const executed = Object.values(counts).reduce((n, group) => n + group.examples, 0);
    const comparison = Object.values(counts).every(r => r.compared) ? '各パックのCLIと応答を照合しました。' : '';
    return '<h3>追加パック</h3><p>Engine・Tapa・分岐の検査は' + fmt(executed) + '問。' + comparison +
      'うち基本例題を各1問と分岐の計' + fmt(samples.length) + '問を日本語PCで開き、入力と正答・変更例の判定を保存しました。' +
      '対応表は検証版に導入したパックと標準の定義を使用しています。外部のルールDBや個人の編集は含みません。</p>' +
      '<p>総合一覧 ' + fmt(menu.total) + '件。Kitの盤面 ' + fmt(menu.kit) + '件、専用画面 ' + fmt(menu.embedded) +
      '件、手動確認 ' + fmt(menu.manual) + '件。</p>' +
      (screens ? '<p>専用画面は' + fmt(menu.embedded) + '件で計' + fmt(screens.length) + '問の初期判定と解析を日本語PCで確認しました。' +
        'EngineのAPIで解答と整合性も確認しました。専用画面のJSONはKitの読込対象外です。</p>' : '') +
      Object.entries(manifests).map(([id, hash]) => '<p>' + esc(id) + '　manifest SHA-256</p><code class="code">' +
        esc(hash) + '</code>').join('') +
      '<div class="actions">' + Object.keys(counts).map(id => link('packs/' + id + '.json', id + ' の検査記録', id + '.json')).join('') + '</div>';
  }
  const recheck = window.mountQARecheck({
    items: all.filter(item => item.type !== 'catalog'), anchor, tabTypes,
    navigate(item) {
      if (item.type !== mode || !active.includes(item)) {
        mode = item.type;
        search.value = '';
        options();
      }
      selected = item;
      refresh({ replace: true });
      get('details').scrollIntoView();
      get('reviewButton')?.focus({ preventScroll: true });
    },
  });
  function details() {
    const i = active.indexOf(selected);
    get('details').innerHTML = !selected ? '<p class="empty">検索語や絞り込み条件を変えてください。</p>' :
      ({ standard, feature, catalog, pack, dedicated })[mode](selected) +
      '<div class="footnav">' + (i > 0 ? '<a href="#' + anchor(active[i - 1]) + '">前の項目</a>' : '<span></span>') +
      '<span class="sub">' + (i + 1) + ' / ' + active.length + '</span>' +
      (i < active.length - 1 ? '<a href="#' + anchor(active[i + 1]) + '">次の項目</a>' : '<span></span>') + '</div>';
    recheck.attach(selected, active);
    document.title = selected ? selected.name + ' | Puzzle Kit QAリスト' : 'Puzzle Kit QAリスト';
  }
  function show(value) {
    mode = value === 'issue' ? 'feature' : value === 'undecided' || value === 'recent' ? 'standard' : value;
    search.value = '';
    options();
    if (value !== mode) filter.value = value;
    selected = mode === 'standard' ? first : base()[0];
    refresh({ replace: true });
  }
  document.addEventListener('click', event => {
    const el = event.target.closest('button, a');
    if (!el) return;
    const opt = el.dataset;
    if (opt.show || opt.tab) show(opt.show ?? opt.tab);
    else if (opt.initial) {
      initialCheck = opt.initial === 'verdict';
      details();
      get('details').querySelector('[data-initial="' + opt.initial + '"]').focus({ preventScroll: true });
    } else if (opt.compare) {
      packCompare = opt.compare;
      details();
      get('details').querySelector('[data-compare="' + packCompare + '"]').focus({ preventScroll: true });
    } else if (opt.pair || opt.view) {
      pair = opt.pair ?? pair;
      device = opt.view ?? device;
      details();
      get('details').querySelector(opt.pair ? '[data-pair="' + pair + '"]' : '[data-view="' + device + '"]')
        .focus({ preventScroll: true });
    } else if (opt.zoom) {
      const src = opt.zoom, label = el.querySelector('img').alt;
      get('large').src = src;
      get('large').alt = label;
      get('imageName').textContent = label;
      get('original').href = src;
      get('zoom').showModal();
    } else if (el.id === 'about') get('method').showModal();
    else if (el.closest('#cases') && el.hash === location.hash) get('details').scrollIntoView();
  });
  window.addEventListener('hashchange', () => {
    const hit = find();
    if (!hit) return;
    selected = hit;
    if (selected.type !== mode || !active.includes(hit)) {
      mode = selected.type;
      search.value = '';
      options();
    }
    refresh();
    const region = get('details');
    const top = region.getBoundingClientRect().top;
    if (top < 0 || top > innerHeight / 3) region.scrollIntoView();
    region.focus({ preventScroll: true });
  });
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  }
  search.addEventListener('input', () => refresh({ replace: true }));
  filter.addEventListener('change', () => refresh({ replace: true }));
  get('methodBody').innerHTML =
    '<h3>試験した版</h3><p>' + date(data.started) + ' 〜 ' + date(data.finished) + '（日本時間）に検証したローカルの製品ビルドです。' +
    '実際に配信中の版とは異なる場合があります。</p><code class="code">' + esc(data.kit) + '</code>' +
    (newRows.length ? '<p>比較対象 ' + esc(data.previous.slice(0, 8)) + ' から追加した標準例題は' + newRows.length +
      '種類です。</p><p>' + newRows.map(r => esc(r.name)).join('、') + '</p>' : '') +
    '<h3>確認した内容</h3><p>標準パズルは各1問を使いました。問題、正答、1か所を変えた解答をルール付きJSONで開き直し、盤面、設定と判定を確認しました。自動解答は公開版の solver-kit ' +
    esc(data.sdk) + ' を使用しています。すべてのサイズや問題で解けることを保証する試験ではありません。</p>' +
    '<p>最後の記入が消えた場合は「未確定」です。変更例で正解が出ないことを確認しています。「要修正」は検証時の機能に問題があったことを示します。</p>' +
    packScope() +
    '<h3>画面と環境</h3><p>標準例題は日本語PCの Chromium ' + esc(data.environments.chromium) +
    '（1280×900）と英語スマホの WebKit ' + esc(data.environments.webkit) +
    '（390×844、タッチのエミュレーション）で撮影しました。その他の機能は詳細欄に環境を記載しました。</p>' +
    '<p>すべて新しいブラウザ環境を使い、外部通信を遮断しました。実機の権限、共有サービスへの保存、プリンターでの仕上がりは確認していません。</p>' +
    '<h3>保存ファイル</h3><p>標準例題にはルールデータベースの「JSON を開く」を使います。マスターの盤面や印刷設定のJSONは、それぞれの機能から読み込んでください。</p>' +
    '<p>画像をクリックすると拡大します。オフラインで使う場合は、フォルダの構成を保ったまま index.html を開いてください。</p>' +
    '<p class="sub">PNG ' + fmt(data.numImages) + '枚（出力例を含む）。<a href="checksums.json" download>各ファイルの照合用ハッシュ</a></p>';
  renderMetrics();
  options();
  refresh();
})();
