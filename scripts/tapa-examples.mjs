import { createHash } from 'node:crypto';

// The export joins collection entries to documents by ID and to the file
// catalog by its explicit variant number. Neither array order is significant.
export function indexTapaExamples({ records, collection }, variants, read) {
  if (!Array.isArray(variants) || !Array.isArray(collection) || !Array.isArray(records) ||
      !collection.length || variants.length !== collection.length || records.length !== collection.length)
    throw Error('Invalid Tapa collection');
  const docs = new Map(records.map(row => [row.id, row]));
  const files = new Map(variants.map(row => [row.no, row]));
  if (docs.size !== records.length || files.size !== variants.length ||
      new Set(variants.map(row => row.id)).size !== variants.length)
    throw Error('Unmatched Tapa example file');
  return collection.map(entry => {
    const file = files.get(entry.no);
    const doc = docs.get(entry.id);
    if (!file || !doc || !Number.isSafeInteger(entry.no) || entry.no < 0 ||
        file.cat !== entry.category || file.author !== entry.author || doc.examples?.base !== file.count ||
        typeof file.id !== 'string' || !/^[a-z0-9_-]+$/.test(file.id) || file.id === 'variants')
      throw Error('Unmatched Tapa example file');
    files.delete(entry.no);
    docs.delete(entry.id);
    const bytes = read(file.id);
    if (bytes.length > 2_000_000) throw Error('Oversized Tapa example file');
    const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (!Array.isArray(data) || !data.length || data.length !== file.count)
      throw Error('Invalid Tapa example count');
    return { ...entry, examplesFile: { key: file.id, sha256: createHash('sha256').update(bytes).digest('hex') } };
  });
}
