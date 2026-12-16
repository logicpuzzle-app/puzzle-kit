import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

export function catalogForHosting(rows, parseRuleCatalog) {
  if (!Array.isArray(rows) || !rows.length) throw Error('No published rules');
  // Reuse the browser's validation of text, references, IDs and the shared corpus hash.
  // Require the projection to match exactly. In particular never pass extra database
  // fields through just because the reader would ignore them.
  const documents = parseRuleCatalog(rows);
  const fetchedAt = documents[0].record?.fetchedAt;
  const allowed = new Set(['id', 'recordId', 'source', 'record', 'ja', 'en', 'editor', 'player', 'solver',
    'ruleSet', 'items', 'elements', 'name', 'enName', 'variants']);
  for (const [i, row] of rows.entries()) {
    const { record } = documents[i];
    if (!record || record.fetchedAt !== fetchedAt || Object.keys(row).some(key => !allowed.has(key)))
      throw Error('Expected a single published snapshot');
    const expected = { ...record, source: 'puzsq-rules' };
    if (!Object.keys(expected.refs).length) delete expected.refs;
    if (!isDeepStrictEqual(row.record, JSON.parse(JSON.stringify(expected))))
      throw Error('Unexpected fields in published record');
  }
  const data = JSON.stringify(rows) + '\n';
  if (Buffer.byteLength(data) > 16 * 1024 * 1024) throw Error('Catalog too large');
  return { data, count: documents.length, hash: documents[0].record.corpusHash, fetchedAt,
    sha256: createHash('sha256').update(data).digest('hex') };
}

export function verifyMain(revision, tracking, remote) {
  if (!/^[a-f0-9]{40}$/.test(revision) || revision !== tracking || remote !== revision + '\trefs/heads/main')
    throw Error('Deploy only from the current origin/main commit');
}
