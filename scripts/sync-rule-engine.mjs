#!/usr/bin/env node
// Opt in with a trusted, local checkout of a provider. An ordinary build of
// this public project never downloads or publishes another repository.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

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
  for (const row of manifest.records) {
    if (row.source !== 'elements' || !row.examples?.base) continue;
    const matches = catalog.filter(g => g?.id === row.id &&
      (g.id !== 'custom' || (row.recordId && row.recordId === g.recordId)) &&
      isDeepStrictEqual(g.constraints, row.solver.constraints));
    if (matches.length !== 1 || !matches[0].sample) continue;
    const { h, w, cells, borders, edgeClues, outside, vertexClues, clusterSize } = matches[0].sample;
    row.boardSample = { h, w, cells, borders, edgeClues, outside, vertexClues, clusterSize };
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
  if (!tapa) await includeBoardSamples(next);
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
