// This module runs only during an opt-in sync. Keep the provider, its artwork
// and all example files inside the local pack, out of the published library.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import profiles from '../src/rule-kit/shared/profiles.json' with { type: 'json' };

const profilesByGenre = new Map(profiles.map(spec => [spec.genre, spec]));

export function inputProfile(row) {
  const spec = profilesByGenre.get(row.id);
  if (!spec || row.source !== 'native' || row.editor?.profile?.topology !== spec.topology) return;
  const layers = spec.layers ?? [spec.layer];
  if (!isDeepStrictEqual(row.player, { layers }) ||
      !isDeepStrictEqual(row.editor.tools, spec.tools)) return;
  const cs = row.solver.constraints;
  if (cs.length !== spec.tools.length + layers.length + 1 ||
      !layers.every(layer => cs.some(c => c.type === 'output' && c.layer === layer)) ||
      !cs.some(c => c.type === 'relation' && c.operator === spec.operator) ||
      !spec.tools.every(tool => cs.some(c => c.type === 'tool' && c.tool === tool))) return;
  return spec;
}

// A single file keeps the input vocabulary consistent across cached deployments.
// Do not bundle the editor, persistence, event handlers or solver from the pack.
export async function packInputTools(root, manifest) {
  const { build } = await import('vite');
  const input = fileURLToPath(new URL('./provider-inputs.mjs', import.meta.url));
  const options = {
    root, configFile: false, publicDir: false, envFile: false, logLevel: 'error',
    resolve: { alias: { 'installed-board': path.join(root, 'js') } },
    build: {
      target: 'es2022', minify: 'esbuild', write: false,
      lib: { entry: input, formats: ['es'], fileName: () => 'inputs.js' },
    },
  };
  const result = await build(options);
  const files = (Array.isArray(result) ? result : [result]).flatMap(group => group.output);
  if (files.length !== 1 || files[0].type !== 'chunk' || files[0].imports.length || files[0].dynamicImports.length)
    throw Error('Expected a self-contained board vocabulary');
  const source = files[0].code;
  const revision = createHash('sha256').update(source).digest('hex');
  fs.writeFileSync(path.join(root, 'kit/inputs.js'), source + '\nexport const revision = "' + revision + '";\n',
    { flag: 'wx' });
  manifest.inputs = revision;
}
