import { useCallback, useEffect, useRef, useState } from 'react';
import { engineOrigin, fetchRules, importRows, localPresets, maxBytes, type RuleSnapshot } from './database';

const origin = import.meta.env.DEV
  ? engineOrigin(import.meta.env.VITE_RULE_ENGINE_ORIGIN, window.location.hostname) : null;

export function useRuleDatabase() {
  const [snapshot, setSnapshot] = useState<RuleSnapshot>(localPresets);
  const [busy, setBusy] = useState(!!origin);
  const [error, setError] = useState<string | null>(null);
  const current = useRef<AbortController | null>(null);

  const load = useCallback(async (file?: File) => {
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    setError(null);
    setBusy(true);
    try {
      let next: RuleSnapshot;
      if (file) {
        if (file.size > maxBytes) throw new Error('size');
        const text = await file.text();
        if (controller.signal.aborted) return;
        next = { source: 'file', filename: file.name, rows: importRows(JSON.parse(text)) };
      } else if (origin) {
        next = await fetchRules(origin, controller.signal);
      } else {
        next = localPresets();
      }
      if (!controller.signal.aborted) setSnapshot(next);
    } catch (err) {
      if (controller.signal.aborted) return;
      const reason = err instanceof Error ? err.message : '';
      if (reason === 'size' || reason === 'noSnapshot') setError(reason);
      else setError(file || err instanceof SyntaxError || reason.startsWith('Invalid rule data') ? 'invalid' : 'connection');
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (origin) void load();
    return () => current.current?.abort();
  }, [load]);

  return { origin, snapshot, busy, error, load };
}
