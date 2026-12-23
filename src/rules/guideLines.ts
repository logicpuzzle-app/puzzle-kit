import type { RuleLanguage } from '../rule-kit/catalog';
import type { ProgramSession } from '../rule-kit/session';

interface GuideLine {
  text: string;
  numbers: number[];
  refs: string[];
}

/** Only the installed collection's own text has its document's line mapping.
 * An imported, edited or translated copy may have different line breaks. */
export function guideLines({ text, program }: Pick<ProgramSession, 'program' | 'text'>, lang: RuleLanguage): GuideLine[] {
  const lines = text[lang];
  const refs = program.collection && !program.branch && text === program.doc
    ? program.doc.constraintRefs?.[lang] : undefined;
  if (refs?.length !== lines.length || !refs.every(row => row.length)) {
    return lines.map((line, i) => ({ text: line, numbers: [i + 1], refs: [] }));
  }
  const grouped = new Map<string, GuideLine>();
  lines.forEach((line, i) => {
    const existing = grouped.get(line);
    if (existing) {
      existing.numbers.push(i + 1);
      existing.refs = [...new Set([...existing.refs, ...refs[i]])];
    } else {
      grouped.set(line, { text: line, numbers: [i + 1], refs: [...refs[i]] });
    }
  });
  return [...grouped.values()];
}
