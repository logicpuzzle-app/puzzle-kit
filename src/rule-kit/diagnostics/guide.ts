import type { RuleDocument, RuleLanguage } from '../catalog';
import type { Anchor } from './profiles';

/** Keep provider references authoritative. A shared relation reference can
 * span a whole document, so require a unique sentence in this language. */
export function relatedRules(doc: RuleDocument, lang: RuleLanguage, { ref, anchor }: { ref: string; anchor?: Anchor }) {
  const refs = doc.constraintRefs?.[lang];
  const lines = doc[lang];
  if (!refs || refs.length !== lines.length) return [];
  const phrase = anchor?.[lang === 'ja' ? 0 : 1];
  const matches = refs.flatMap((keys, i) =>
    keys.includes(ref) && (!anchor || phrase && lines[i].includes(phrase)) ? [i + 1] : []);
  return anchor && matches.length !== 1 ? [] : matches;
}
