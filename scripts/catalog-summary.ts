import { refersToRule } from '../src/rule-kit/identity';
import type { BranchExample } from '../src/rule-kit/branchExamples';
import { filters, numberedExamples, type RuleRow, type RuleSnapshot } from '../src/rules/database';
import { coverageOf } from '../src/rules/ruleCoverage';
import { compareSources, comparisonKind } from '../src/rules/sourceComparisons';
import { variantBoard, variantRecords } from '../src/rules/variantStore';

function count(keys: string[]) {
  const groups = new Map<string, number>();
  for (const key of keys) groups.set(key, (groups.get(key) ?? 0) + 1);
  return Object.fromEntries([...groups].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
}

/** Reproduce the menu with an empty draft store. Only publish aggregates.
 * The active DB can override installed variant trees. A manifest count by
 * itself does not show whether the corresponding entry can be opened. */
export function catalogSummary(snapshot: RuleSnapshot) {
  const { rows, records } = variantRecords(snapshot, []);
  const kit = rows.filter(filters.builtin);
  const embedded = rows.filter(row => row.program && !filters.builtin(row));
  const manual = rows.filter(filters.manualFilter);
  if (kit.length + embedded.length + manual.length !== rows.length) throw Error('Unclassified menu row');
  const comparisons = compareSources(rows);
  const gaps = (group: RuleRow[]) => count(group.flatMap(row => coverageOf(row).map(item => item.kind)));
  const numbered = (tapa: boolean, canVerify: boolean) => {
    const sizes = kit.filter(row => filters.tapa(row) === tapa)
      .map(row => numberedExamples(row, canVerify)).filter(n => n > 0);
    return { rows: sizes.length, examples: sizes.reduce((total, n) => total + n, 0) };
  };
  const links: string[] = [];
  const examples = new Set<BranchExample>();
  const series = new Map<string, number>();
  let collectionLinks = 0;
  const linked = new Map<string, number>();
  let baseLinks = 0;
  for (const tree of records.values()) for (const node of tree.nodes) {
    if (snapshot.source === 'file' || !node.target) continue;
    const target = rows.find(row => refersToRule(row, node.target));
    for (const number of node.examples ?? [1]) {
      const opened = variantBoard(target, node, number, { tree, records });
      if (opened?.branch) {
        examples.add(opened.branch);
        links.push(opened.branch.condition);
      } else if (opened?.collection) {
        collectionLinks++;
        series.set(opened.doc.key, opened.examples.base);
      } else if (opened?.exampleDigest) {
        baseLinks++;
        linked.set(opened.doc.key, opened.examples.base);
      }
    }
  }
  return {
    menu: { total: rows.length, kit: kit.length, embedded: embedded.length, manual: manual.length },
    filters: Object.fromEntries(Object.entries(filters).map(([key, filter]) => [key, rows.filter(filter).length])),
    kit: count(kit.map(row => row.binding ? 'preset' : row.program?.collection ? 'tapa' :
      row.board?.relation ? 'relation' : 'elements')),
    embeddedNeeds: gaps(embedded),
    manualDrawing: gaps(manual),
    manualReferences: {
      ...count(manual.map(row => comparisonKind(comparisons.get(row)))),
      lines: count([...comparisons.values()].flatMap(group => group.map(line => line.language))),
    },
    numbered: {
      engine: numbered(false, true), tapa: numbered(true, true),
      engineWithoutDigest: numbered(false, false), tapaWithoutDigest: numbered(true, false),
    },
    branches: {
      installedExamples: snapshot.runtime?.programs.reduce((n, program) => n + (program.branchExamples?.length ?? 0), 0) ?? 0,
      reachableExamples: examples.size, reachableLinks: links.length, byCondition: count(links),
    },
    linkedSeries: {
      reachableLinks: baseLinks, series: linked.size,
      examples: [...linked.values()].reduce((total, n) => total + n, 0),
    },
    tapaBranches: {
      reachableLinks: collectionLinks, series: series.size,
      examples: [...series.values()].reduce((total, n) => total + n, 0),
    },
  };
}
