#!/usr/bin/env node
// Opt in with a trusted, local checkout of a provider. An ordinary build of
// this public project never downloads or publishes another repository.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

import conditions from '../src/rule-kit/branchConditions.json' with { type: 'json' };
import relationProfiles from '../src/rule-kit/relationProfiles.json' with { type: 'json' };
import { inputProfile, packInputTools } from './pack-input-tools.mjs';
import { indexTapaExamples } from './tapa-examples.mjs';

const project = fileURLToPath(new URL('../', import.meta.url));
const tapa = process.argv[2] === '--tapa';
const engine = tapa ? process.argv[3] ?? process.env.TAPA_DIR : process.argv[2] ?? process.env.PUZZLE_ENGINE_DIR;
if (!engine) throw Error(tapa ? 'Usage: npm run rules:tapa -- /path/to/tapa' : 'Usage: npm run rules:sync -- /path/to/puzzle-engine');
const exporter = path.resolve(engine, 'scripts/export-rule-kit.mjs');
if (!fs.existsSync(exporter)) throw Error('Missing provider scripts/export-rule-kit.mjs');

const target = path.join(project, 'public', tapa ? 'rule-tapa' : 'rule-engine');
const marker = 'manifest.json';
function verify(directory) {
  if (!fs.lstatSync(directory).isDirectory()) throw Error('Invalid rule-engine directory');
  const manifest = JSON.parse(fs.readFileSync(path.join(directory, marker), 'utf8'));
  if (manifest.format !== 'puzzle-engine/rule-kit' || manifest.version !== 1 ||
      (manifest.family ?? 'engine') !== (tapa ? 'tapa' : 'engine') || !manifest.records?.length ||
      manifest.records.some(row => row.record || !row.solver?.constraints?.length))
    throw Error('Invalid rule-engine export');
  const assets = tapa ? ['js/kit/workbench.js', 'js/wasm/tapagen.wasm', 'data/variants.json']
    : ['js/rules/workbench.js', 'js/solver.worker.js', 'js/wasm/kgen.js', 'js/wasm/kgen.wasm', 'data/genres.json'];
  for (const file of ['kit/index.html', ...assets]) {
    if (!fs.statSync(path.join(directory, file)).isFile()) throw Error('Missing ' + file);
  }
}

// Keep the provider's public example numbers. These are offsets within one
// matched catalog entry, unrelated to a puzzle's own serial number or IDs.
function variantSamples(directory, genre, row, trees, describe) {
  const { examples } = row;
  const nodes = trees?.find(t => t.root === (row.recordId ?? row.id))?.nodes;
  if (!Array.isArray(nodes) || typeof describe !== 'function') return;
  if (!examples.variants || examples.variants !== genre.variantCount || examples.base !== genre.count ||
      !/^[a-z0-9][a-z0-9-]*$/.test(genre.id) || !Array.isArray(genre.variants)) return;
  const file = path.join(directory, 'data/variants', genre.id + '.json');
  if (!fs.existsSync(file)) return;
  const records = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!Array.isArray(records) || records.length !== examples.variants) return;
  const samples = [];
  for (const [offset, puzzle] of records.entries()) {
    if (puzzle?.genre !== genre.id || !Array.isArray(puzzle.variants) || puzzle.variants.length !== 1 ||
        !genre.variants.includes(puzzle.variants[0])) continue;
    const [condition] = puzzle.variants;
    if (!Object.hasOwn(conditions, condition)) continue;
    const number = examples.base + offset + 1;
    const owners = nodes.filter(n => n.target === row.id && n.examples?.includes(number));
    if (owners.length !== 1) continue;
    const [node] = owners;
    const descriptions = describe(puzzle);
    // Cross-check the public branch against the provider before associating
    // it with a condition. Node IDs and titles encode no program semantics.
    if (descriptions.length !== 1 || descriptions[0].id !== condition ||
        !node.ja || descriptions[0].description !== node.ja) continue;
    const clause = conditions[condition];
    if (!genre.constraints.some(c => c.type === 'output' && c.layer === clause.layer)) continue;
    const matched = clause.readings
      ? genre.constraints.some(c => c.type === 'relation' && clause.readings.some(r => r.operator === c.operator))
      : genre.constraints.some(c => c.type === 'rule' && c.rule.type === clause.rule);
    if (!matched) continue;
    // Never strip an unfamiliar feature to make a board appear compatible.
    const { genre: _genre, variants: _variants, n: _serial, hash: _hash, ...sample } = puzzle;
    const fields = condition === 'kurodoko' ? ['h', 'w', 'cells', 'bounds'] : ['h', 'w', 'cells', 'borders'];
    if (!Object.keys(sample).every(key => fields.includes(key))) continue;
    samples.push({ nodeId: node.id, number, condition, sample });
  }
  return samples.length ? samples : undefined;
}

// The provider keeps the data-only sets together in a JS module. Export
// only the matched examples. The shared genre has no unique data path.
function combinationDigest(directory, entry, row) {
  const { samples, ruleSet } = entry;
  if (!row.recordId || !isDeepStrictEqual(row.solver.ruleSet, ruleSet) ||
      !Array.isArray(samples) || samples.length !== entry.count || !isDeepStrictEqual(samples[0], entry.sample)) return;
  const data = [];
  for (const [offset, puzzle] of samples.entries()) {
    if (puzzle?.genre !== entry.id || puzzle.n !== offset + 1 || !isDeepStrictEqual(puzzle.ruleSet, ruleSet)) return;
    const { ruleSet: _set, hash: _hash, ...sample } = puzzle;
    if (Object.keys(sample).some(key => !['genre', 'n'].includes(key) && !Object.hasOwn(row.boardSample, key))) return;
    data.push(sample);
  }
  const bytes = Buffer.from(JSON.stringify({ recordId: row.recordId, ruleSet, data }) + '\n');
  if (bytes.length > 2_000_000) return;
  const digest = createHash('sha256').update(bytes).digest('hex');
  const folder = path.join(directory, 'data', 'kit');
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, digest + '.json'), bytes, { flag: 'wx' });
  return digest;
}

// Match the series to its preview before advertising a numbered selector.
// Do not carry a provider's individual solution hashes into the manifest.
function exampleDigest(directory, entry, row, profile) {
  if (row.examples.base <= 1 || entry.count !== row.examples.base || !/^[a-z0-9][a-z0-9-]*$/.test(entry.id)) return;
  if (entry.id === 'custom') return combinationDigest(directory, entry, row);
  const file = path.join(directory, 'data', entry.id + '.json');
  if (!fs.existsSync(file) || fs.statSync(file).size > 2_000_000) return;
  const bytes = fs.readFileSync(file);
  const data = JSON.parse(bytes);
  const bends = profile?.style === 'bend-arrows';
  const settings = inputProfile(row)?.fields ?? [];
  if (!Array.isArray(data) || data.length !== entry.count || !isDeepStrictEqual(data[0], entry.sample) ||
      !data.every((sample, i) => sample?.genre === entry.id && sample.n === i + 1 &&
        Object.keys(sample).every(key => ['n', 'genre', 'hash'].includes(key) ||
          (key === 'shape' && bends ? ['sashigane', 'l-route'].includes(sample.shape) : settings.includes(key) || Object.hasOwn(row.boardSample, key))))) return;
  return createHash('sha256').update(bytes).digest('hex');
}

// Add a small, data-only preview to this local installation. Some providers
// have several programs called "custom". Match each record and its complete
// constraint program before copying any clues. Never copy an answer or hash.
async function includeBoardSamples(directory) {
  const file = path.join(directory, marker);
  const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
  const catalog = JSON.parse(fs.readFileSync(path.join(directory, 'data/genres.json'), 'utf8'));
  if (!Array.isArray(catalog)) return;
  const definitions = path.join(directory, 'js/rules/collections.js');
  if (fs.existsSync(definitions)) {
    const { collections } = await import(pathToFileURL(definitions).href);
    if (Array.isArray(collections)) catalog.push(...collections);
  }
  const source = path.join(directory, 'js/variants.js');
  const describe = fs.existsSync(source) ? (await import(pathToFileURL(source).href)).variantDescriptions : undefined;
  if (manifest.records.some(inputProfile)) await packInputTools(directory, manifest);
  for (const row of manifest.records) {
    if (!row.examples?.base) continue;
    const shared = inputProfile(row);
    const shading = row.source === 'native' && isDeepStrictEqual(row.player, { layers: ['shade'] });
    const rooms = shading && isDeepStrictEqual(row.editor, { tools: ['region'], profile: { regions: true } });
    const profile = row.source === 'native' && relationProfiles.find(({ tools, operators, profile: settings, layer = 'shade' }) =>
      isDeepStrictEqual(row.player, { layers: [layer] }) &&
      isDeepStrictEqual(row.editor, { tools, profile: settings ?? (tools.includes('region') ? { regions: true } : {}) }) &&
      row.solver.constraints.some(c => c.type === 'relation' && operators.includes(c.operator)));
    if (!rooms && !profile && !shared && row.source !== 'elements') continue;
    const matches = catalog.filter(g => g?.id === row.id &&
      (g.id !== 'custom' || (row.recordId && row.recordId === g.recordId)) &&
      isDeepStrictEqual(g.constraints, row.solver.constraints));
    if (matches.length !== 1 || !matches[0].sample) continue;
    if (rooms || profile || shared) {
      const [entry] = matches;
      const { genre, n: _serial, hash: _hash, ...sample } = entry.sample;
      const fields = row.editor.profile.regions ? ['h', 'w', 'cells', 'borders'] : ['h', 'w', 'cells'];
      if (shared) {
        fields.push(...(shared.fields ?? []));
        if (shared.topology === 'triangle-four') fields.push('triangleClues');
        if (shared.topology === 'paired-square') fields.push('secondCells');
        for (const [name, field] of [['edgeClue', 'edgeClues'], ['vertexClue', 'vertexClues'], ['outsideClue', 'outside']])
          if (row.editor.profile[name]) fields.push(field);
      }
      if (profile?.count === 'clusterSize') fields.push('clusterSize');
      if (profile?.style === 'bend-arrows') fields.push('shape');
      if (profile?.profile?.outsideClue) fields.push('outside');
      if (profile?.profile?.vertexClue) fields.push('vertexClues');
      if (genre !== entry.id || entry.count !== row.examples.base ||
          !Object.keys(sample).every(key => fields.includes(key))) continue;
      row.boardSample = sample;
    } else {
      const { h, w, cells, borders, edgeClues, outside, vertexClues, clusterSize } = matches[0].sample;
      row.boardSample = { h, w, cells, borders, edgeClues, outside, vertexClues, clusterSize };
    }
    row.variantSamples = variantSamples(directory, matches[0], row, manifest.variantTrees, describe);
    row.exampleDigest = exampleDigest(directory, matches[0], row, profile);
  }
  fs.writeFileSync(file, JSON.stringify(manifest) + '\n');
}

const exists = fs.existsSync(target);
if (exists) verify(target);
const temp = path.join(project, 'artifacts');
fs.mkdirSync(temp, { recursive: true });
const staging = fs.mkdtempSync(path.join(temp, 'rule-engine-'));
const next = path.join(staging, 'bundle');
const previous = path.join(staging, 'previous');
try {
  execFileSync(process.execPath, [exporter, next], { stdio: 'inherit' });
  verify(next);
  if (tapa) {
    const file = path.join(next, marker);
    const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
    const variants = JSON.parse(fs.readFileSync(path.join(next, 'data/variants.json'), 'utf8'));
    manifest.collection = indexTapaExamples(manifest, variants, key =>
      fs.readFileSync(path.join(next, 'data', key + '.json')));
    fs.writeFileSync(file, JSON.stringify(manifest) + '\n');
  } else await includeBoardSamples(next);
  if (exists) fs.renameSync(target, previous);
  try {
    fs.renameSync(next, target);
  } catch (error) {
    if (exists) fs.renameSync(previous, target);
    throw error;
  }
  if (exists) fs.rmSync(previous, { recursive: true });
} finally {
  // A failed rollback must leave the previous export available for recovery.
  if (!fs.existsSync(previous)) fs.rmSync(staging, { recursive: true, force: true });
}
