import { useCallback, useEffect, useRef, useState } from 'react';
import type { RuleRuntime, RuntimeFamily } from '../lib/rule-kit';
import { isBoardFile, readBoardFile } from '../rule-kit/boardFile';
import { attachRuntime, createRuntimeLoader, engineOrigin, fetchRules, importRows, localPresets, maxBytes, type RuleSnapshot } from './database';

const origin = import.meta.env.DEV
  ? engineOrigin(import.meta.env.VITE_RULE_ENGINE_ORIGIN, window.location.hostname) : null;

const hasCatalog = !!origin || import.meta.env.RULE_KIT_CATALOG === true;
const families: RuntimeFamily[] = [];
if (import.meta.env.RULE_KIT_RUNTIME) families.push('engine');
if (import.meta.env.RULE_TAPA_RUNTIME) families.push('tapa');
const installed = families.length > 0;

export function useRuleDatabase() {
  const [loadRuntime] = useState(() => createRuntimeLoader(families));
  const [{ snapshot, revision }, setCatalog] = useState(() => ({ snapshot: localPresets(), revision: 0 }));
  const [loading, setLoading] = useState<'catalog' | 'file' | null>(hasCatalog || installed ? 'catalog' : null);
  const [error, setError] = useState<string | null>(null);
  const current = useRef<AbortController | null>(null);

  const load = useCallback(async (file?: File, english = false) => {
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    setError(null);
    setLoading(file ? 'file' : 'catalog');
    let runtime: RuleRuntime | undefined;
    try {
      if (installed) {
        try {
          const result = await loadRuntime(controller.signal);
          if (controller.signal.aborted) return;
          if (!result.complete) setError('runtimeError');
          runtime = result.runtime;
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
        const data: unknown = JSON.parse(text);
        if (isBoardFile(data)) {
          try {
            return { ...readBoardFile(data, runtime, english), runtime };
          } catch {
            setError('invalidBoardFile');
            return;
          }
        }
        next = { source: 'file', filename: file.name, rows: importRows(data) };
      } else if (hasCatalog) {
        next = await fetchRules(origin, controller.signal);
      } else {
        next = localPresets();
      }
      if (!controller.signal.aborted) {
        const snapshot = attachRuntime(next, runtime);
        setCatalog(previous => ({ snapshot, revision: previous.revision + 1 }));
        if (file) return 'catalog' as const;
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      if (runtime && !file) {
        setCatalog(previous => previous.snapshot.source === 'local'
          ? { snapshot: attachRuntime(previous.snapshot, runtime), revision: previous.revision + 1 }
          : previous);
      }
      const reason = err instanceof Error ? err.message : '';
      if (!file && !origin && hasCatalog) setError('catalogError');
      else if (reason === 'size' || reason === 'noSnapshot') setError(reason);
      else setError(file || err instanceof SyntaxError || reason.startsWith('Invalid rule data') ? 'invalid' : 'connection');
    } finally {
      if (!controller.signal.aborted) {
        current.current = null;
        setLoading(null);
      }
    }
  }, [loadRuntime]);

  useEffect(() => {
    if (hasCatalog || installed) void load();
    return () => current.current?.abort();
  }, [load]);

  function cancelFile() {
    if (loading !== 'file') return;
    current.current?.abort();
    current.current = null;
    setLoading(null);
    setError(null);
    // A file can be picked before the initial catalog finishes loading.
    if (revision === 0 && (hasCatalog || installed)) void load();
  }

  return { origin, hasCatalog, snapshot, revision, busy: loading !== null, openingFile: loading === 'file', cancelFile, error, load };
}
