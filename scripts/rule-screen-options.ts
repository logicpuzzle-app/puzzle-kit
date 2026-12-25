import { parseArgs } from 'node:util';
import { resolve } from 'node:path';

export function screenOptions(args: string[]) {
  const { positionals, values } = parseArgs({
    args, allowPositionals: true, options: {
      rule: { type: 'string' }, branch: { type: 'string' }, number: { type: 'string' },
      from: { type: 'string', default: 'kit' }, language: { type: 'string' },
      output: { type: 'string' }, identical: { type: 'boolean' },
    },
  });
  const { rule, branch, number, from, language, output, identical } = values;
  const key = /^[a-zA-Z0-9_-]+$/;
  if (positionals.length !== 2 || positionals.some(path => !path) || !rule || !key.test(rule) ||
      (branch !== undefined && !key.test(branch)) ||
      (from !== 'kit' && from !== 'embedded') || (language !== undefined && language !== 'ja' && language !== 'en') ||
      (number !== undefined && (!/^[1-9][0-9]*$/.test(number) || !Number.isSafeInteger(Number(number)))) ||
      output === '') {
    throw Error('Usage: npm run qa:rules -- BEFORE_DIST AFTER_DIST --rule KEY [--branch KEY] [--number N] ' +
      '[--from kit|embedded] [--language ja|en] [--output NEW_DIRECTORY] [--identical]');
  }
  const query = new URLSearchParams({ rule });
  if (branch) query.set('branch', branch);
  return {
    before: resolve(positionals[0]), after: resolve(positionals[1]), rule, branch, number, from,
    route: '/rules?' + query, languages: language ? [language] : ['ja', 'en'], identical,
    output: output ? resolve(output) : resolve('artifacts/qa', 'rules-' + new Date().toISOString().replace(/[:.]/g, '-')),
  };
}

/** Runs inside a blank page so QA can decode Chromium's own PNGs without
 * a platform-dependent image package. Never execute scripts from a report. */
export async function compareScreens(pngs: [string, string]) {
  const images = await Promise.all(pngs.map(async data => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + data;
    await image.decode();
    return image;
  }));
  const [a, b] = images;
  const { width, height } = a;
  if (!width || !height || width !== b.width || height !== b.height) throw Error('Mismatched screenshots');
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const [left, right] = images.map(image => {
    ctx.drawImage(image, 0, 0);
    return ctx.getImageData(0, 0, width, height).data;
  });
  const diff = ctx.createImageData(width, height);
  let changed = 0;
  for (let i = 0; i < left.length; i += 4) {
    const delta = Math.max(Math.abs(left[i] - right[i]), Math.abs(left[i+1] - right[i+1]),
      Math.abs(left[i+2] - right[i+2]), Math.abs(left[i+3] - right[i+3]));
    if (delta > 0) changed++;
    // Count every change but keep subtle background shifts paler than
    // the outlines, numbers and marks that need visual inspection.
    const weight = delta > 0 ? Math.min(1, 0.10 + delta / 160) : 0;
    const gray = 190 + (right[i] + right[i+1] + right[i+2]) / 12;
    diff.data[i] = gray * (1 - weight) + 191 * weight;
    diff.data[i+1] = gray * (1 - weight) + 22 * weight;
    diff.data[i+2] = gray * (1 - weight) + 86 * weight;
    diff.data[i+3] = 255;
  }
  ctx.putImageData(diff, 0, 0);
  return { changed, pixels: width * height, image: canvas.toDataURL().split(',')[1] };
}
