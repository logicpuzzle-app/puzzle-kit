import { useEffect, useState } from 'react';
import { readVariantFile, type VariantFile } from '../rule-kit/variants';
import { engineOrigin } from './database';

export function databaseOrigin(value: unknown, hostname: string) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.origin === value ? value : engineOrigin(value, hostname);
  } catch { return null; }
}

const source = databaseOrigin(import.meta.env.VITE_RULE_DATABASE_ORIGIN, location.hostname);

export function databaseUrl(root: string, id: string) {
  if (!source || !/^rule-\d{4}$/.test(root)) return;
  const url = new URL(source);
  url.hash = root;
  url.searchParams.set('branch', id);
  return url.href;
}

// Only the configured source and the window that opened this tab can reply.
// A preview never replaces an IndexedDB draft until the user requests it.
export function useVariantPreview() {
  const [file, setFile] = useState<VariantFile>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const token = new URLSearchParams(location.hash.slice(1)).get('preview');
    if (!token) return;
    const route = new URLSearchParams(location.search);
    const root = route.get('rule'), branch = route.get('branch');
    const owner = window.opener as Window | null;
    const finish = () => {
      const url = new URL(location.href);
      url.hash = '';
      history.replaceState(null, '', url);
      window.opener = null;
    };
    if (!source || !root || !branch || !owner || !/^[a-f0-9-]{36}$/.test(token)) {
      setFailed(true);
      finish();
      return;
    }
    function cleanup() {
      window.clearTimeout(timer);
      window.removeEventListener('message', receive);
    }
    function receive(event: MessageEvent) {
      if (event.origin !== source || event.source !== owner ||
          event.data?.type !== 'puzzle-kit/preview' || event.data.token !== token) return;
      cleanup();
      finish();
      try {
        const payload = event.data.payload;
        if (typeof payload !== 'string' || new Blob([payload]).size > 2 * 1024 * 1024) throw Error('size');
        const preview = readVariantFile(JSON.parse(payload), root!);
        if (!preview.nodes.some(n => n.id === branch)) throw Error('branch');
        setFile(preview);
      } catch { setFailed(true); }
    }
    const timer = window.setTimeout(() => { cleanup(); finish(); setFailed(true); }, 20000);
    window.addEventListener('message', receive);
    owner.postMessage({ type: 'puzzle-kit/ready', root, branch, token }, source);
    return cleanup;
  }, []);
  return { file, failed, discard: () => { setFile(undefined); setFailed(false); } };
}
