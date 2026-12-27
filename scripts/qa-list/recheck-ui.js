globalThis.mountQARecheck = ({ items, anchor, tabTypes, navigate }) => {
  const el = id => document.getElementById(id);
  const byId = new Map(items.map(item => [anchor(item), item]));
  const store = globalThis.createQARecheck(globalThis.PUZZLE_QA_REPORT, items.map(anchor));
  const [untested, ok, bad, hold] = store.states;
  const dialog = el('manual'), header = el('reviews'), filter = el('manualFilter');
  const text = (tag, value) => {
    const node = document.createElement(tag);
    node.textContent = value;
    return node;
  };
  let dirty = false, open = false, current, active = [], downloadURL;
  const leave = event => {
    event.preventDefault();
    event.returnValue = true;
  };
  function changed(next) {
    if (dirty !== next) {
      dirty = next;
      if (dirty) window.addEventListener('beforeunload', leave);
      else window.removeEventListener('beforeunload', leave);
    }
    const counts = store.counts();
    const done = counts[ok] + counts[bad];
    header.textContent = '再確認 ' + done + ' / ' + items.length + (dirty ? '（未保存）' : '');
    if (el('reviewHint')) el('reviewHint').textContent =
      dirty ? '未保存です。閉じる前にJSONを保存してください。' : '手動の判定とメモだけを保存します。';
  }
  function mark(list) {
    for (const link of list.matches('a') ? [list] : list.querySelectorAll('a')) {
      const id = link.hash.slice(1);
      if (!byId.has(id)) continue;
      const label = link.querySelector('small');
      const { status, note } = store.get(id);
      label.querySelector('.review-mark')?.remove();
      if (status !== untested || note) {
        const mark = text('span', '　再確認 ' + status + (note ? '・メモ' : ''));
        mark.className = 'review-mark';
        label.append(mark);
      }
    }
  }
  function remaining() {
    const index = active.indexOf(current);
    for (let i = 1; i < active.length; i++) {
      const next = active[(index + i) % active.length];
      if (store.get(anchor(next)).status === untested) return next;
    }
  }
  function updateEditor() {
    if (!current) return;
    const item = store.get(anchor(current));
    el('reviewButton').textContent = item.status === untested && !item.note ? '再確認を記録'
      : '再確認　' + item.status + (item.note ? '・メモ' : '');
    if (!open) return;
    el('reviewResult').value = item.status;
    // Do not touch the value during composition of Japanese text.
    if (el('reviewMemo').value !== item.note) el('reviewMemo').value = item.note;
    el('reviewNext').disabled = !remaining();
  }
  function attach(row, visible) {
    current = row && row.type !== 'catalog' ? row : undefined;
    if (!current) return;
    active = visible;
    const tags = el('details').querySelector('.tags');
    const button = text('button', '再確認を記録');
    button.id = 'reviewButton';
    button.setAttribute('aria-controls', 'reviewPanel');
    tags.append(button);
    tags.after(el('reviewEditor').content.cloneNode(true));
    const panel = el('reviewPanel'), note = el('reviewMemo'), status = el('reviewResult');
    note.maxLength = store.limit;
    for (const state of store.states) status.add(new Option(state, state));
    function toggle(value) {
      open = value;
      panel.hidden = !open;
      button.setAttribute('aria-expanded', String(open));
      if (open) changed(dirty);
      updateEditor();
    }
    button.onclick = () => toggle(!open);
    function record() {
      store.set(anchor(row), status.value, note.value);
      changed(true);
      updateEditor();
      const selected = el('cases').querySelector('a[aria-current]');
      if (selected) mark(selected);
    }
    status.onchange = record;
    note.oninput = record;
    el('reviewNext').onclick = () => {
      const next = remaining();
      if (next) navigate(next);
    };
    el('reviewList').onclick = overview;
    toggle(open);
  }
  function list() {
    const nav = el('reviewItems');
    nav.replaceChildren();
    for (const item of items) {
      const id = anchor(item);
      const { status, note } = store.get(id);
      if (filter.value === 'notes' ? !note : status !== filter.value) continue;
      const link = document.createElement('a');
      link.href = '#' + id;
      link.append(text('small', [tabTypes[item.type], item.code, item.number ? '例題 ' + item.number : '', status].filter(Boolean).join('　')));
      link.append(text('strong', item.name));
      if (note) link.append(text('p', note));
      link.addEventListener('click', event => {
        event.preventDefault();
        dialog.close();
        open = true;
        navigate(item);
      });
      nav.append(link);
    }
    el('reviewTotal').textContent = nav.childElementCount + ' / ' + items.length + '件';
    if (!nav.children.length) nav.append(text('p', '該当する項目はありません。'));
    nav.scrollTop = 0;
  }
  function choices() {
    const counts = store.counts();
    el('reviewSummary').replaceChildren(...store.states.map(s => text('span', s + ' ' + counts[s] + '件')));
    const choice = filter.value || untested;
    filter.replaceChildren();
    for (const s of store.states) filter.add(new Option(s + '　' + counts[s] + '件', s));
    filter.add(new Option('メモあり', 'notes'));
    filter.value = choice;
    list();
  }
  function notify(value, error = false) {
    el('reviewMessage').textContent = value;
    el('reviewMessage').classList.toggle('bad', error);
  }
  function overview() {
    choices();
    notify(dirty ? '未保存の記録があります。' : '');
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  filter.onchange = list;
  header.onclick = overview;
  el('saveReview').onclick = () => {
    const file = new Blob([store.serialize() + '\n'], { type: 'application/json' });
    if (downloadURL) URL.revokeObjectURL(downloadURL);
    downloadURL = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = downloadURL;
    link.download = 'puzzle-kit-review-' + globalThis.PUZZLE_QA_REPORT.slice(0, 12) + '.json';
    document.body.append(link);
    link.click();
    link.remove();
    changed(false);
    notify('ダウンロードを開始しました。保存先にファイルがあることを確認してください。');
  };
  const input = el('reviewFile');
  el('loadReview').onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    el('loadReview').disabled = true;
    try {
      if (file.size > store.maxBytes) throw Error('ファイルが大きすぎます。再確認JSONを選んでください。');
      const json = await file.text();
      const prior = store.size;
      const count = store.merge(json);
      choices();
      changed(dirty || (prior > 0 && prior !== store.size));
      updateEditor();
      mark(el('cases'));
      notify(count + '件の記録を読み込みました。');
    } catch (error) {
      notify(error.message, true);
    } finally {
      el('loadReview').disabled = false;
    }
  };
  changed(false);
  return { attach, mark };
};
