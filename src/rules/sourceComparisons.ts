import { structuralKey, type RuleElement, type RuleLanguage } from '../lib/rule-kit';
import type { RuleRow } from './database';

interface ReferenceGroup {
  members: RuleElement[];
  sources: { key: string; name: string; line: number }[];
}

export interface LineComparison {
  language: RuleLanguage;
  line: number;
  text: string;
  groups: ReferenceGroup[];
}

export type SourceComparisons = Map<RuleRow, LineComparison[]>;
export const comparisonKinds = ['shared', 'different', 'unmatched'] as const;

export function comparisonKind(lines: LineComparison[] | undefined) {
  if (!lines?.length) return 'unmatched';
  return lines.some(line => line.groups.length > 1) ? 'different' : 'shared';
}

const languages = ['ja', 'en'] as const;
const keyOf = (hash: string, lang: RuleLanguage, text: string) => JSON.stringify([hash, lang, text]);

/** A comparison is a reading aid, never a binding. Look up pointers only in
 * their own accepted record. Equivalent sets can use different pointer order
 * and the same phrase can have several incompatible readings. */
export function compareSources(rows: RuleRow[]): SourceComparisons {
  const index = new Map<string, Map<string, ReferenceGroup>>();
  for (const { doc, program } of rows) {
    if (!program || doc?.source !== 'elements' || !doc.record) continue;
    const { record } = doc;
    const elements = new Map(doc.elements.map(e => [e.ref, e]));
    for (const lang of languages) {
      const links = record.refs[lang];
      if (!links) continue;
      record[lang]?.split(/\r?\n/).forEach((text, i) => {
        const refs = links[i];
        if (!text.trim() || !refs?.length) return;
        const members = refs.map(ref => elements.get(ref));
        if (!members.every(member => !!member)) return;
        const key = keyOf(record.corpusHash, lang, text);
        const groups = index.get(key) ?? new Map<string, ReferenceGroup>();
        const signature = JSON.stringify(members.map(e => structuralKey([e.group, e.value])).sort());
        const group = groups.get(signature) ?? { members, sources: [] };
        group.sources.push({ key: doc.key, name: record.name, line: i + 1 });
        groups.set(signature, group);
        index.set(key, groups);
      });
    }
  }

  const comparisons: SourceComparisons = new Map();
  if (!index.size) return comparisons;
  for (const row of rows) {
    const { doc } = row;
    if (doc?.source !== 'database' || !doc.record || !row.changes.some(change => change.kind === 'manual')) continue;
    const { record } = doc;
    const matches: LineComparison[] = [];
    for (const language of languages) {
      record[language]?.split(/\r?\n/).forEach((text, i) => {
        const groups = index.get(keyOf(record.corpusHash, language, text));
        if (groups) matches.push({ language, line: i + 1, text, groups: [...groups.values()] });
      });
    }
    if (matches.length) comparisons.set(row, matches);
  }
  return comparisons;
}
