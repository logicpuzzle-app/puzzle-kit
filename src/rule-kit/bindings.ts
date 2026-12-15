import type { ConstraintCatalog, ConstraintRule, ConstraintSchema } from '../constraints/types.js';
import { sameElement, type RuleDocument, type RuleGroup, type RuleValue } from './catalog.js';

export interface RuleHost {
  catalog: Pick<ConstraintCatalog, 'getSchema'>;
  hasCheck?: (name: string) => boolean;
  solvers?: SolverSupport;
}

export interface SolverSupport {
  cspuz: { hasSolver(pid: string): boolean };
  solverKit: { hasSolver(pid: string): boolean };
}

export function selectRuleSolver(pid: string | null, support?: SolverSupport) {
  if (!pid || !support) return null;
  if (support.cspuz.hasSolver(pid)) return 'cspuz';
  if (support.solverKit.hasSolver(pid)) return 'solver-kit';
  return null;
}

export interface RuleConstraint {
  rule: ConstraintRule;
  refs: string[];
  /** Undefined if the host did not supply a check registry. */
  missingChecks?: string[];
}

export interface RuleBinding {
  schema: ConstraintSchema;
  constraints: RuleConstraint[];
  solver: ReturnType<typeof selectRuleSolver>;
  unmappedRefs: string[];
}

type Link = [group: RuleGroup, value: RuleValue, ...constraintIds: string[]];
type Preset = [recordId: string, genre: string | null, pid: string, links?: Link[]];

function loop(prefix: string, action: 'cellLoop' | 'vertexLoop', requireLine = true): Link {
  const ids = ['loop-draw', 'no-branch', 'no-cross', 'no-deadend', 'single-loop'];
  if (requireLine) ids.push('line-exist');
  return ['actions', action, ...ids.map(id => `${prefix}.${id}`)];
}

// Each row was checked against the registered Puzzle Kit schema. An empty
// target list means an engine feature has no equivalent in that preset.
const presets: Preset[] = [
  ['rule-0003', 'slitherlink', 'slither', [
    loop('slither', 'vertexLoop'),
    ['tools', 'side-count', 'slither.clue-range'],
    ['rules', { type: 'sideCount' }, 'slither.clue-count'],
  ]],
  ['rule-0004', 'masyu', 'mashu', [
    loop('mashu', 'cellLoop'),
    ['tools', 'white', 'mashu.circles'],
    ['tools', 'black', 'mashu.circles'],
    ['rules', { type: 'pearl', color: 'white' }, 'mashu.white-straight', 'mashu.white-turn-neighbor', 'mashu.pass-all-pearls'],
    ['rules', { type: 'pearl', color: 'black' }, 'mashu.black-turn', 'mashu.black-extend', 'mashu.pass-all-pearls'],
  ]],
  ['rule-0005', 'yajilin', 'yajilin', [
    ['actions', 'shade', 'yajilin.shade-cells'],
    loop('yajilin', 'cellLoop', false),
    ['tools', 'arrow-number', 'yajilin.arrow-number'],
    ['tools', 'unused'],
    ['rules', { type: 'visit', cells: 'unshaded' }, 'yajilin.no-line-on-shade', 'yajilin.no-empty-cell'],
    ['rules', { type: 'arrowCount' }, 'yajilin.arrow-count'],
    ['rules', { type: 'separate', neighbors: 'orthogonal' }, 'yajilin.no-adjacent-shade'],
  ]],
  ['rule-0007', 'numberlink', 'numlin'],
  ['rule-0008', 'nurikabe', 'nurikabe', [
    ['actions', 'shade', 'nurikabe.shade-cells'],
    ['tools', 'number', 'nurikabe.island-numbers'],
    ['tools', 'question', 'nurikabe.island-numbers'],
    ['tools', 'sea'],
    ['rules', { type: 'islands', target: 'white' }, 'nurikabe.island-has-number', 'nurikabe.one-number-per-island', 'nurikabe.island-size'],
    ['rules', { type: 'connected', color: 'black' }, 'nurikabe.shade-connected'],
    ['rules', { type: 'noSquare', color: 'black' }, 'nurikabe.no-2x2-shade'],
  ]],
  ['rule-0009', 'heyawake', 'heyawake'],
  ['rule-0012', 'lits', 'lits'],
  ['rule-0014', 'norinori', 'norinori', [
    ['actions', 'shade', 'norinori.shade-cells'],
    ['tools', 'region', 'norinori.rooms'],
    ['rules', { type: 'quota', groups: ['room'], count: 2 }, 'norinori.room-shade-max', 'norinori.room-shade-min', 'norinori.room-shade-required'],
    ['rules', { type: 'dominoes' }, 'norinori.shade-block-max', 'norinori.shade-block-min'],
  ]],
  ['rule-0020', 'akari', 'lightup', [
    ['actions', 'lamp', 'akari.place-lights'],
    ['tools', 'wall', 'akari.wall-numbers'],
    ['tools', 'wall-number', 'akari.wall-numbers'],
    ['rules', { type: 'illuminate' }, 'akari.all-cells-lit', 'akari.no-light-conflict'],
    ['rules', { type: 'neighborCount', neighbors: 'orthogonal' }, 'akari.wall-number-count'],
  ]],
  ['rule-0021', 'sudoku', 'sudoku', [
    ['actions', 'number', 'sudoku.fill-numbers', 'sudoku.complete'],
    ['tools', 'number', 'sudoku.given-numbers'],
    ['tools', 'region'],
    ['tools', 'unused'],
    ['rules', { type: 'numberRange', max: 'sudoku' }, 'sudoku.given-numbers', 'sudoku.fill-numbers'],
    ['rules', { type: 'allDifferent', groups: ['row', 'column', 'room'] }, 'sudoku.row-unique', 'sudoku.column-unique', 'sudoku.box-unique'],
  ]],
  ['rule-0022', 'kakuro', 'kakuro'],
  ['rule-0047', 'nurimisaki', 'nurimisaki'],
  ['rule-0062', 'nanro', 'nanro'],
  ['rule-0071', null, 'ayeheya'],
  ['rule-0154', 'simple-gako', 'simplegako'],
  ['rule-0182', 'simple-loop', 'simpleloop', [
    loop('simpleloop', 'cellLoop', false),
    ['tools', 'unused', 'simpleloop.empty-cells'],
    ['rules', { type: 'visit', cells: 'all' }, 'simpleloop.no-empty-cell'],
  ]],
  ['rule-0283', 'choco-banana', 'cbanana'],
  ['rule-0515', 'akichiwake', 'akichi'],
];

/** Resolve only reviewed base presets. Never use imported text, a supplied
 * pid, or a solver field to register a schema or change the host catalog. */
export function resolveRule(doc: RuleDocument, host: RuleHost): RuleBinding | null {
  if (doc.source === 'variant' || doc.puzzleSpecific) return null;
  const preset = presets.find(([record, genre]) => record === doc.recordId && genre === doc.id);
  if (!preset) return null;
  const [, genre, pid, links] = preset;
  if (doc.source !== (links ? 'elements' : genre ? 'native' : 'database')) return null;
  return bindSchema(host, pid, links ?? [], doc.elements);
}

/** Discover the local presets even when no snapshot is available. This
 * does not manufacture any database records or sentence references. */
export function listRulePresets(host: RuleHost) {
  return presets.flatMap(([recordId, id, pid]) => {
    const binding = bindSchema(host, pid, [], []);
    return binding ? [{ recordId, id, binding }] : [];
  });
}

function bindSchema(host: RuleHost, pid: string, links: Link[], elements: RuleDocument['elements']): RuleBinding | null {
  const schema = host.catalog.getSchema(pid);
  if (schema?.pid !== pid) return null;
  const rules = [...schema.problem, ...schema.answer, ...schema.validation];
  const refs = new Map(rules.map(rule => [rule.id, [] as string[]]));
  const unmappedRefs: string[] = [];
  const remaining = [...elements];
  for (const [group, value, ...ids] of links) {
    const i = remaining.findIndex(e => e.group === group && sameElement(e.value, value));
    if (i < 0) return null;
    const [element] = remaining.splice(i, 1);
    if (!ids.length) unmappedRefs.push(element.ref);
    for (const id of ids) {
      const targets = refs.get(id);
      if (!targets) return null;
      targets.push(element.ref);
    }
  }
  if (remaining.length) return null;
  return {
    schema,
    constraints: rules.map(rule => ({
      rule,
      refs: refs.get(rule.id)!,
      missingChecks: host.hasCheck
        ? (rule.pzpr?.checklist ?? []).filter(name => !host.hasCheck!(name)) : undefined,
    })),
    solver: selectRuleSolver(pid, host.solvers),
    unmappedRefs,
  };
}
