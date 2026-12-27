// A classic script so the report works from a local file without a server.
// Keep the captured test result immutable. Manual entries only belong to
// this exact set of cases and attachments, including the run timestamps.
globalThis.createQARecheck = (report, ids) => {
  const states = ['未実施', '合格', '要修正', '保留'];
  const limit = 2000;
  const keys = new Set(ids);
  if (!/^[0-9a-f]{64}$/.test(report) || keys.size !== ids.length) throw Error('再確認用の検証記録が正しくありません。');
  const entries = new Map();
  const empty = Object.freeze({ status: states[0], note: '' });
  const format = 'puzzle-kit-qa-review-v1';
  const isObject = (value, fields) => value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === fields.length && fields.every(f => Object.hasOwn(value, f));
  function check(id, status, note) {
    if (!keys.has(id)) throw Error('この検証に含まれない項目があります。');
    if (!states.includes(status) || typeof note !== 'string' || note.length > limit)
      throw Error('判定かメモの内容が正しくありません。');
    return Object.freeze({ status, note });
  }
  function get(id) {
    if (!keys.has(id)) throw Error('この検証に含まれない項目があります。');
    return entries.get(id) ?? empty;
  }
  function set(id, status, note) {
    const entry = check(id, status, note);
    if (status === empty.status && !note) entries.delete(id);
    else entries.set(id, entry);
  }
  function counts() {
    const result = Object.fromEntries(states.map(s => [s, 0]));
    for (const id of keys) result[get(id).status]++;
    return result;
  }
  function serialize() {
    const records = [...entries].map(([id, item]) => ({ id, ...item }));
    return JSON.stringify({ format, report, records }, null, 2);
  }
  function merge(text) {
    const invalid = 'この一覧で保存した再確認JSONを選んでください。';
    let file;
    try { file = JSON.parse(text); }
    catch { throw Error(invalid); }
    if (!isObject(file, ['format', 'report', 'records']) || file.format !== format ||
        !Array.isArray(file.records) || file.records.length > keys.size) throw Error(invalid);
    if (file.report !== report) throw Error('検証版が異なります。保存時のQAリストで開いてください。');
    const pending = new Map();
    for (const record of file.records) {
      if (!isObject(record, ['id', 'status', 'note'])) throw Error(invalid);
      const { id, status, note } = record;
      const entry = check(id, status, note);
      if (pending.has(id)) throw Error('同じ項目が2回以上含まれています。');
      if (entries.has(id) && (status !== get(id).status || note !== get(id).note))
        throw Error('現在の再確認と内容が異なる項目があります。別のタブで一覧を開き、読み込んでください。');
      pending.set(id, entry);
    }
    for (const [id, record] of pending) set(id, record.status, record.note);
    return pending.size;
  }
  return Object.freeze({
    states: Object.freeze(states), limit, counts, get, set, serialize, merge,
    get size() { return entries.size; },
    // Allow JSON escaping of all characters, plus record and document fields.
    maxBytes: 4096 + ids.reduce((sum, id) => sum + 256 + 6 * (id.length + limit), 0),
  });
};
