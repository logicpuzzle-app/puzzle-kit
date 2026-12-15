import { useCallback, useEffect, useRef, useState } from 'react';
import { combineRuleRuntimes, type RuntimeFamily } from '../lib/rule-kit';
import { puzzleKitHost } from '../rule-kit/host';
import { attachRuntime, fetchRuntime, engineOrigin, fetchRules, importRows, localPresets, maxBytes, type RuleSnapshot } from './database';

const origin = import.meta.env.DEV
  ? engineOrigin(import.meta.env.VITE_RULE_ENGINE_ORIGIN, window.location.hostname) : null;

const families: RuntimeFamily[] = [];
if (import.meta.env.RULE_KIT_RUNTIME) families.push('engine');
if (import.meta.env.RULE_TAPA_RUNTIME) families.push('tapa');
const installed = families.length > 0;

export function useRuleDatabase() {
  const [snapshot, setSnapshot] = useState<RuleSnapshot>(localPresets);
  const [busy, setBusy] = useState(!!origin || installed);
  const [error, setError] = useState<string | null>(null);
  const current = useRef<AbortController | null>(null);

  const load = useCallback(async (file?: File) => {
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    setError(null);
    setBusy(true);
    let runtime: Awaited<ReturnType<typeof fetchRuntime>> | undefined;
    try {
      if (installed) {
        try {
          const results = await Promise.allSettled(families.map(family => fetchRuntime(controller.signal, family)));
          if (controller.signal.aborted) return;
          const parts = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
          if (parts.length !== results.length) setError('runtimeError');
          if (parts.length) runtime = combineRuleRuntimes(parts, puzzleKitHost);
        } catch {
          if (controller.signal.aborted) return;
          setError('runtimeError');
        }
      }
      if (controller.signal.aborted) return;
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
      if (!controller.signal.aborted) setSnapshot(attachRuntime(next, runtime));
    } catch (err) {
      if (controller.signal.aborted) return;
      if (runtime && !file) {
        setSnapshot(previous => previous.source === 'local' ? attachRuntime(previous, runtime) : previous);
      }
      const reason = err instanceof Error ? err.message : '';
      if (reason === 'size' || reason === 'noSnapshot') setError(reason);
      else setError(file || err instanceof SyntaxError || reason.startsWith('Invalid rule data') ? 'invalid' : 'connection');
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (origin || installed) void load();
    return () => current.current?.abort();
  }, [load]);

  return { origin, snapshot, busy, error, load };
}
