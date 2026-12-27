import { arrowPuzzles } from '../constraints/schemas/arrowClues.js';
import { numberedLines } from '../constraints/schemas/numberedLines.js';
import { terrainLoops } from '../constraints/schemas/terrainLoops.js';
import { roomLoops } from '../constraints/schemas/roomLoops.js';
import { divisions } from '../constraints/schemas/divisions.js';
import { tilePuzzles } from '../constraints/schemas/tilePuzzles.js';
import { numberEntries } from '../constraints/schemas/numberEntries.js';
import { colorings } from '../constraints/schemas/coloring.js';
import type { ConstraintCatalog, ConstraintRule, ConstraintSchema } from '../constraints/types.js';
import { ConstraintIndex, type Constraint, type Layer } from './sets.js';
import { elementConstraints, sameElement, type RuleDocument, type RuleGroup, type RuleValue } from './catalog.js';

export interface RuleHost {
  catalog: Pick<ConstraintCatalog, 'getSchema'> & { getProvider?: (pid: string) => string | undefined };
  hasCheck?: (name: string) => boolean;
  solvers?: SolverSupport;
}

export interface SolverSupport {
  cspuz: { hasSolver(pid: string): boolean };
  solverKit: { hasSolver(pid: string): boolean };
}

export function selectRuleSolver(pid: string | null, support?: SolverSupport, installedProgram = false): 'rule-engine' | 'cspuz' | 'solver-kit' | null {
  if (installedProgram) return 'rule-engine';
  if (!pid || !support) return null;
  if (support.solverKit.hasSolver(pid)) return 'solver-kit';
  if (support.cspuz.hasSolver(pid)) return 'cspuz';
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
  /** Engine authoring tool → problem constraints. No target means a reviewed gap. */
  tools: { tool: string; targets: string[] }[];
  solver: ReturnType<typeof selectRuleSolver>;
  solverChecked: boolean;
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
    ['tools', 'unused', 'yajilin.arrow-number'],
    ['rules', { type: 'visit', cells: 'unshaded' }, 'yajilin.no-line-on-shade', 'yajilin.no-empty-cell'],
    ['rules', { type: 'arrowCount' }, 'yajilin.arrow-count'],
    ['rules', { type: 'separate', neighbors: 'orthogonal' }, 'yajilin.no-adjacent-shade'],
  ]],
  ['rule-0007', 'numberlink', 'numlin'],
  ['rule-0008', 'nurikabe', 'nurikabe', [
    ['actions', 'shade', 'nurikabe.shade-cells'],
    ['tools', 'number', 'nurikabe.island-numbers'],
    ['tools', 'question', 'nurikabe.island-numbers'],
    ['tools', 'sea', 'nurikabe.island-numbers'],
    ['rules', { type: 'islands', target: 'white' }, 'nurikabe.island-has-number', 'nurikabe.one-number-per-island', 'nurikabe.island-size'],
    ['rules', { type: 'connected', color: 'black' }, 'nurikabe.shade-connected'],
    ['rules', { type: 'noSquare', color: 'black' }, 'nurikabe.no-2x2-shade'],
  ]],
  ['rule-0009', 'heyawake', 'heyawake'],
  ['rule-0010', 'hitori', 'hitori', [
    ['actions', 'shade', 'hitori.shade-cells'],
    ['tools', 'number', 'hitori.numbers'],
    ['rules', { type: 'uniqueWhiteClues' }, 'hitori.no-duplicate-in-row-col'],
    ['rules', { type: 'separate', neighbors: 'orthogonal' }, 'hitori.no-adjacent-shade'],
    ['rules', { type: 'connected', color: 'white', nonempty: true }, 'hitori.unshade-connected'],
  ]],
  ['rule-0012', 'lits', 'lits'],
  ['rule-0014', 'norinori', 'norinori', [
    ['actions', 'shade', 'norinori.shade-cells'],
    ['tools', 'region', 'norinori.rooms'],
    ['rules', { type: 'quota', groups: ['room'], count: 2 }, 'norinori.room-shade-max', 'norinori.room-shade-min', 'norinori.room-shade-required'],
    ['rules', { type: 'dominoes' }, 'norinori.shade-block-max', 'norinori.shade-block-min'],
  ]],
  ['rule-0017', 'hashiwokakero', 'hashikake'],
  ['rule-0018', 'shikaku', 'shikaku', [
    ['actions', 'rectangles', 'shikaku.rectangles', 'shikaku.rectangle-shape', 'shikaku.complete'],
    ['tools', 'number', 'shikaku.area-numbers'],
    ['tools', 'circle', 'shikaku.area-numbers'],
    ['rules', { type: 'rectangleClue', measure: 'area' }, 'shikaku.one-number-per-rectangle', 'shikaku.area-match'],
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
    ['tools', 'region', 'sudoku.given-numbers'],
    ['tools', 'unused', 'sudoku.given-numbers'],
    ['rules', { type: 'numberRange', max: 'sudoku' }, 'sudoku.given-numbers', 'sudoku.fill-numbers'],
    ['rules', { type: 'allDifferent', groups: ['row', 'column', 'room'] }, 'sudoku.row-unique', 'sudoku.column-unique', 'sudoku.box-unique'],
  ]],
  ['rule-0022', 'kakuro', 'kakuro'],
  ['rule-0023', 'fillomino', 'fillomino'],
  ['rule-0026', null, 'tapa', [
    ['actions', 'shade', 'tapa.shade-cells'],
    ['tools', 'ring-runs', 'tapa.clue-numbers'],
    ['rules', { type: 'whiteClues' }, 'tapa.clue-pattern'],
    ['rules', { type: 'ringRuns' }, 'tapa.clue-pattern'],
    ['rules', { type: 'connected', color: 'black' }, 'tapa.shade-connected'],
    ['rules', { type: 'noSquare', color: 'black' }, 'tapa.no-2x2-shade'],
  ]],
  ['rule-0047', 'nurimisaki', 'nurimisaki'],
  ['rule-0062', 'nanro', 'nanro'],
  ['rule-0071', null, 'ayeheya'],
  ['rule-0154', 'simple-gako', 'simplegako'],
  ['rule-0162', 'nonogram', 'nonogram'],
  ['rule-0182', 'simple-loop', 'simpleloop', [
    loop('simpleloop', 'cellLoop', false),
    ['tools', 'unused', 'simpleloop.empty-cells'],
    ['rules', { type: 'visit', cells: 'all' }, 'simpleloop.no-empty-cell'],
  ]],
  ['rule-0283', 'choco-banana', 'cbanana'],
  ['rule-0515', 'akichiwake', 'akichi'],
];

// Bind native programs by their complete definition. Entries without an
// operator describe v1 interfaces for sets now expressed as separate rules.
const individual = new Map<string, {
  layer: Layer;
  operator?: string;
  tools: Record<string, string | null>;
}>([
  ['hashikake', { layer: 'line', operator: 'island_bridges::Bridges::Hashi',
    tools: { 'bridge-count': 'hashikake.island-numbers', circle: 'hashikake.island-numbers', question: 'hashikake.island-numbers' } }],
  ['fillomino', { layer: 'border', operator: 'fillomino::Fillomino',
    tools: { number: 'fillomino.clue-numbers', question: 'fillomino.clue-numbers', unused: 'fillomino.clue-numbers', region: 'fillomino.clue-numbers' } }],
  ['nonogram', { layer: 'shade', operator: 'rim_clues::Kind::Nonogram',
    tools: { 'outside-runs': 'nonogram.row-clues' } }],
  ['numlin', { layer: 'line', operator: 'pair_routes::Kind::Numberlink',
    tools: { 'ingredient-number': 'numlin.numbers', question: 'numlin.numbers' } }],
  ['heyawake', { layer: 'shade',
    tools: { region: 'heyawake.rooms', 'area-total': 'heyawake.room-number' } }],
  ['lits', { layer: 'shade', operator: 'lits::Lits::Classic',
    tools: { region: 'lits.rooms' } }],
  ['kakuro', { layer: 'value', operator: 'rim_clues::Kind::Kakuro',
    tools: { 'split-counts': 'kakuro.clue-cells', 'outside-sum': 'kakuro.clue-cells', unused: 'kakuro.clue-cells' } }],
  ['nurimisaki', { layer: 'shade', operator: 'sight_shading::Kind::Cape',
    tools: { number: 'nurimisaki.clue-numbers', question: 'nurimisaki.clue-numbers' } }],
  ['nanro', { layer: 'value', operator: 'number_islands::Kind::Nanro',
    tools: { region: 'nanro.rooms', number: 'nanro.given-numbers', question: 'nanro.given-numbers' } }],
  ['simplegako', { layer: 'value', operator: 'number_rooms::Numbers::SimpleGako',
    tools: { number: 'simplegako.given-numbers' } }],
  ['cbanana', { layer: 'shade',
    tools: { number: 'cbanana.clue-numbers' } }],
  ['akichi', { layer: 'shade',
    tools: { region: 'akichi.rooms', 'area-total': 'akichi.room-number' } }],
]);

function partitionLinks(pid: string, count: 'total' | 'largestWhite', symmetry?: 'symmetric' | 'optionalSymmetry'): Link[] {
  const links: Link[] = [
    ['actions', 'shade', pid + '.shading'],
    ['tools', 'region', pid + '.rooms'],
    ['tools', 'area-total', pid + '.room-number'],
    ['rules', { type: 'atLeastOne', color: 'black' }],
    ['rules', { type: 'separate', neighbors: 'orthogonal' }, pid + '.no-adjacent-shade'],
    ['rules', { type: 'connected', color: 'white' }, pid + '.white-connected'],
    ['rules', { type: 'crossingLimit', color: 'white', max: 1 }, pid + '.no-straight-through'],
    ['rules', { type: 'region', check: count }, ...(count === 'total' ? [pid + '.room-shade-count'] :
      [pid + '.room-max-limit', pid + '.room-max-attained'])],
  ];
  if (symmetry) links.push(['rules', { type: 'region', check: symmetry },
    ...(symmetry === 'symmetric' ? [pid + '.shade-symmetry', pid + '.room-symmetry'] : [])]);
  return links;
}

// Newer bundles split some older compiled relations into their constituent
// predicates. Keep loading the original descriptors without inventing refs.
const decomposed = new Map<string, Link[]>([
  ['heyawake', partitionLinks('heyawake', 'total', 'optionalSymmetry')],
  ['akichi', partitionLinks('akichi', 'largestWhite')],
  ['ayeheya', partitionLinks('ayeheya', 'total', 'symmetric')],
  ['cbanana', [
    ['tools', 'number', 'cbanana.clue-numbers'],
    ['actions', 'shade', 'cbanana.shade-cells'],
    ['rules', { type: 'rectangular', color: 'black' }, 'cbanana.shade-rect'],
    ['rules', { type: 'nonRectangular', color: 'white' }, 'cbanana.unshade-not-rect'],
    ['rules', { type: 'sizeClue' }, 'cbanana.number-size'],
  ]],
]);

function definitionsOf([, , pid, links]: Preset) {
  return links ?? decomposed.get(pid);
}

const reviewedSets = new ConstraintIndex<Preset>();
for (const preset of presets) {
  const definitions = definitionsOf(preset);
  if (definitions) {
    const elements = definitions.map(([group, value]) => ({ group, value }));
    reviewedSets.register(elementConstraints(elements), preset);
    continue;
  }
  const entry = individual.get(preset[2]);
  if (!entry?.operator) continue;
  reviewedSets.register([
    ...Object.keys(entry.tools).map((tool): Constraint => ({ type: 'tool', tool })),
    { type: 'output', layer: entry.layer },
    { type: 'relation', operator: entry.operator },
  ], preset);
}

/** Inventory for the compatibility report only. Runtime resolution still
 * requires a complete match of the declared definition. */
export function expectedMapping(recordId: string, genre: string | null) {
  return presets.find(([record, id]) => recordId === record && (genre === 'custom' ? null : genre) === id)?.[2];
}
export function knownClueTools() {
  const tools = new Set<string>();
  for (const preset of presets) {
    for (const [group, tool, ...targets] of definitionsOf(preset) ?? []) {
      if (group === 'tools' && typeof tool === 'string' && targets.length) tools.add(tool);
    }
    for (const [tool, target] of Object.entries(individual.get(preset[2])?.tools ?? {})) if (target) tools.add(tool);
  }
  return tools;
}

function reviewedPreset(doc: RuleDocument) {
  if (doc.solver?.constraints) return reviewedSets.resolve(doc.solver.constraints);
  if (doc.source === 'elements') return reviewedSets.resolve(elementConstraints(doc.elements));
  // Older native descriptors and text-only records have no complete set.
  return presets.find(([record, genre]) => record === doc.recordId && genre === doc.id);
}

export interface RuleAdapters {
  resolve: (constraints: readonly Constraint[], host: RuleHost, doc?: RuleDocument) => RuleBinding | null;
}

/** Index the bundle's reviewed presets. Imported files cannot register adapters. */
export function createRuleAdapters(installed: RuleDocument[], host: RuleHost): RuleAdapters {
  const index = new ConstraintIndex<{ preset: Preset; definition: RuleDocument }>();
  for (const doc of installed) {
    const preset = reviewedPreset(doc);
    if (!preset || !doc.solver?.constraints || !bindPreset(doc, host, preset)) continue;
    index.register(doc.solver.constraints, { preset, definition: doc });
  }
  return {
    resolve(constraints, target, doc) {
      const entry = index.resolve(constraints);
      if (!entry) return null;
      return bindPreset(doc ?? entry.definition, target, entry.preset);
    },
  };
}

export function resolveRule(doc: RuleDocument, host: RuleHost, adapters?: RuleAdapters): RuleBinding | null {
  if (doc.source === 'variant' || doc.puzzleSpecific) return null;
  if (adapters && doc.solver?.constraints) return adapters.resolve(doc.solver.constraints, host, doc);
  const preset = reviewedPreset(doc);
  return preset ? bindPreset(doc, host, preset) : null;
}

function bindPreset(doc: RuleDocument, host: RuleHost, preset: Preset): RuleBinding | null {
  const [, genre, pid, links] = preset;
  if (doc.source === 'elements') {
    const definitions = definitionsOf(preset);
    return definitions ? bindSchema(host, pid, definitions, doc.elements) : null;
  }
  if (links || doc.source !== (genre ? 'native' : 'database')) return null;
  if (doc.source === 'native') {
    const entry = individual.get(pid);
    if (!entry || !doc.editor || doc.player?.layers.length !== 1 || doc.player.layers[0] !== entry.layer ||
        doc.editor.tools.length !== Object.keys(entry.tools).length ||
        !Object.keys(entry.tools).every(tool => doc.editor!.tools.includes(tool))) return null;
  }
  return bindSchema(host, pid, links ?? [], doc.elements);
}

/** Discover the local presets even when no snapshot is available. This
 * does not manufacture any database records or sentence references. */
export function listRulePresets(host: RuleHost) {
  const local = [...colorings, ...numberEntries, ...tilePuzzles, ...divisions, ...roomLoops, ...terrainLoops, ...numberedLines, ...arrowPuzzles].map<Preset>(p => [p.key, p.genre, p.pid]);
  local.push(['rule-0079', 'kouchoku', 'kouchoku']);
  return presets.concat(local).flatMap(preset => {
    const [recordId, id, pid] = preset;
    const binding = bindSchema(host, pid, definitionsOf(preset) ?? []);
    return binding ? [{ recordId, id, binding }] : [];
  });
}

function bindSchema(host: RuleHost, pid: string, links: Link[], elements?: RuleDocument['elements']): RuleBinding | null {
  const schema = host.catalog.getSchema(pid);
  if (schema?.pid !== pid) return null;
  const rules = [...schema.problem, ...schema.answer, ...schema.validation];
  const refs = new Map(rules.map(rule => [rule.id, [] as string[]]));
  const unmappedRefs: string[] = [];
  const tools = Object.entries(links.length ? {} : individual.get(pid)?.tools ?? {}).map(([tool, target]) =>
    ({ tool, targets: target ? [target] : [] }));
  const remaining = [...(elements ?? [])];
  for (const [group, value, ...ids] of links) {
    if (group === 'tools' && typeof value === 'string') tools.push({ tool: value, targets: ids });
    if (!elements) continue;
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
  for (const entry of tools) {
    if (entry.tool === 'outside-runs') entry.targets = schema.problem.filter(r => r.input?.outside === entry.tool).map(r => r.id);
  }
  if (remaining.length || tools.some(({ targets }) =>
      targets.some(id => !schema.problem.some(rule => rule.id === id)))) return null;
  return {
    schema,
    constraints: rules.map(rule => ({
      rule,
      refs: refs.get(rule.id)!,
      missingChecks: host.hasCheck
        ? (rule.pzpr?.checklist ?? []).filter(name => !host.hasCheck!(name)) : undefined,
    })),
    tools,
    solverChecked: !!host.solvers,
    solver: selectRuleSolver(host.catalog.getProvider ? host.catalog.getProvider(pid) ?? null : pid, host.solvers),
    unmappedRefs,
  };
}
