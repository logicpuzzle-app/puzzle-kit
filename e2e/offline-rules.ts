import { realpathSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import type { BrowserContext } from '@playwright/test';

export const offlineOrigin = 'https://puzzle-kit.invalid';

const types = new Map(Object.entries({
  '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.wasm': 'application/wasm', '.css': 'text/css', '.html': 'text/html',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp',
  '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf',
}));

// The caller supplies a canonical build root. Only client routes can
// resolve to the app shell. A missing worker or example must stay missing.
export function ruleAsset(root: string, url: URL, method: string) {
  if (url.origin !== offlineOrigin || url.protocol !== 'https:' || method !== 'GET' ||
      url.username || url.password) return;
  const { pathname } = url;
  let path: string;
  if (/^\/(?:(?:rules|master|edit|play|paint|svg-export)\/?)?$/.test(pathname)) {
    path = join(root, 'index.html');
  } else {
    if (!/^\/(?:(?:assets|favicons|solver-kit|rule-tapa|rule-engine|fonts)\/[\w./@+-]+|logo\.ico|vite\.svg|embedded\.html|rule-catalog\.json)$/.test(pathname)) return;
    path = resolve(root, '.' + pathname);
  }
  if (!path.startsWith(root + sep)) return;
  if (statSync(path, { throwIfNoEntry: false })?.isDirectory()) path = join(path, 'index.html');
  const contentType = types.get(extname(path));
  if (contentType && statSync(path, { throwIfNoEntry: false })?.isFile() && realpathSync(path) === path)
    return { path, contentType };
}

export function installedBuild(directory: string) {
  const root = realpathSync(directory);
  for (const path of ['/', '/rule-engine/manifest.json', '/rule-tapa/manifest.json',
    '/rule-engine/js/wasm/kgen.wasm', '/rule-tapa/js/wasm/tapagen.wasm']) {
    if (!ruleAsset(root, new URL(path, offlineOrigin), 'GET'))
      throw Error('Build the QA client with both rule packs. Missing ' + path);
  }
  return root;
}

export async function serveRuleAssets(context: BrowserContext, root: string) {
  const blocked: string[] = [];
  await context.routeWebSocket('**/*', async socket => {
    blocked.push('WebSocket ' + new URL(socket.url()).origin);
    await socket.close();
  });
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    // WebKit may route in-memory images created by a drawing export.
    if (url.protocol === 'blob:' && url.origin === offlineOrigin && request.resourceType() === 'image' &&
        request.method() === 'GET') return route.continue();
    const file = ruleAsset(root, url, request.method());
    if (file) return route.fulfill(file);
    blocked.push(request.method() + ' ' + url.origin + url.pathname);
    return route.abort('blockedbyclient');
  });
  return blocked;
}
