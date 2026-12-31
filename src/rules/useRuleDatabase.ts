import { isPresetFile, readPresetFile } from '../rule-kit/presetFile';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RuleRuntime, RuntimeFamily } from '../lib/rule-kit';
import { isBoardFile, readBoardFile } from '../rule-kit/boardFile';
import { attachRuntime, createRuntimeLoader, engineOrigin, fetchRules, importRows, localPresets, maxBytes, type InstallProgramChecks, type RuleSnapshot } from './database';

const origin = import.meta.env.DEV
  ? engineOrigin(import.meta.env.VITE_RULE_ENGINE_ORIGIN, window.location.hostname) : null;

const hasCatalog = !!origin || import.meta.env.RULE_KIT_CATALOG === true;
const families: RuntimeFamily[] = [];
if (import.meta.env.RULE_KIT_RUNTIME) families.push('engine');
if (import.meta.env.RULE_TAPA_RUNTIME) families.push('tapa');
const installed = families.length > 0;

// This view keeps the independent presets reachable even when a catalog
// has a different rule, or an installed board, with the same record key.
const canSwitch = hasCatalog || installed;
export function useRuleDatabase(startWithPresets = false, installChecks?: InstallProgramChecks) {
  const [presetsOnly, setPresetsOnly] = useState(canSwitch && startWithPresets);
  const loadRuntime = useMemo(() => createRuntimeLoader(families, installChecks), [installChecks]);
  const [{ snapshot, revision }, setCatalog] = useState(() => ({ snapshot: localPresets(), revision: 0 }));
  const [loading, setLoading] = useState<'catalog' | 'file' | null>(canSwitch && !presetsOnly ? 'catalog' : null);
  const [error, setError] = useState<string | null>(null);
  const current = useRef<AbortController | null>(null);
  const needsCatalog = useRef(canSwitch && !presetsOnly);

  function switchSource() {
    if (!canSwitch || loading) return;
    needsCatalog.current = presetsOnly;
    setPresetsOnly(!presetsOnly);
    setLoading(presetsOnly ? 'catalog' : null);
    setError(null);
    setCatalog(previous => ({ snapshot: localPresets(), revision: previous.revision + 1 }));
  }

  const load = useCallback(async (file?: File, english = false) => {
    current.current?.abort();
    current.current = new AbortController();
    const { signal } = current.current;
    setError(null);
    setLoading(file ? 'file' : 'catalog');
    let runtime: RuleRuntime | undefined;
    if (installed && !presetsOnly) {
      try {
        const result = await loadRuntime(signal);
        if (signal.aborted) return;
        if (!result.complete) setError('runtimeError');
        runtime = result.runtime;
      } catch {
        if (signal.aborted) return;
        setError('runtimeError');
      }
    }

    function publish(next: RuleSnapshot) {
      const snapshot = attachRuntime(next, runtime);
      setCatalog(previous => ({ snapshot, revision: previous.revision + 1 }));
      needsCatalog.current = false;
    }
    function finish() {
      if (signal.aborted) return;
      needsCatalog.current = false;
      current.current = null;
      setLoading(null);
    }
    async function loadCatalog() {
      try {
        const next = hasCatalog && !presetsOnly ? await fetchRules(origin, signal) : localPresets();
        if (!signal.aborted) publish(next);
      } catch (err) {
        if (signal.aborted) return;
        if (runtime) {
          setCatalog(previous => previous.snapshot.source === 'local'
            ? { snapshot: attachRuntime(previous.snapshot, runtime), revision: previous.revision + 1 }
            : previous);
        }
        const reason = err instanceof Error ? err.message : '';
        const message = !origin && hasCatalog ? 'catalogError' :
          reason === 'size' || reason === 'noSnapshot' ? reason :
          err instanceof SyntaxError || reason.startsWith('Invalid rule data') ? 'invalid' : 'connection';
        setError(previous => file && previous ? previous : message);
      } finally {
        finish();
      }
    }
    if (!file) return loadCatalog();
    try {
      if (file.size > maxBytes) throw new Error('size');
      const text = await file.text();
      if (signal.aborted) return;
      const data: unknown = JSON.parse(text);
      if (isBoardFile(data) || isPresetFile(data)) {
        try {
          const board = isPresetFile(data) ? readPresetFile(data, runtime) : readBoardFile(data, runtime, english);
          return { ...board, runtime };
        } catch {
          setError('invalidBoardFile');
          return;
        }
      }
      publish({ source: 'file', filename: file.name, rows: importRows(data) });
      return 'catalog' as const;
    } catch (err) {
      if (!signal.aborted) setError(err instanceof Error && err.message === 'size' ? 'size' : 'invalid');
    } finally {
      // A board or a failed import interrupted startup without replacing the
      // catalog. Finish it using the packs just checked for this file.
      if (!signal.aborted && needsCatalog.current) {
        setLoading('catalog');
        void loadCatalog();
      } else finish();
    }
  }, [loadRuntime, presetsOnly]);

  useEffect(() => {
    if (canSwitch && !presetsOnly) void load();
    return () => current.current?.abort();
  }, [load, presetsOnly]);

  function cancelFile() {
    if (loading !== 'file') return;
    current.current?.abort();
    current.current = null;
    setLoading(null);
    setError(null);
    // A file can be picked before the initial catalog finishes loading.
    if (needsCatalog.current) void load();
  }

  return { origin, hasCatalog: hasCatalog && !presetsOnly, snapshot, revision, busy: loading !== null,
    openingFile: loading === 'file', cancelFile, error, load, canSwitch, presetsOnly, switchSource };
}
