import { useEffect, useMemo, useState } from 'react';
import { variantFile, type VariantFile, type VariantTree } from '../lib/rule-kit';
import { checkVariantLinks, loadVariants, saveVariant, variantRecords, type VariantRecord } from './variantStore';
import type { RuleSnapshot } from './database';

export function useVariantTrees(snapshot: RuleSnapshot) {
  const [drafts, setDrafts] = useState<VariantFile[]>([]);
  const [fileDrafts, setFileDrafts] = useState<VariantFile[]>([]);
  const [status, setStatus] = useState<'loading' | 'local' | 'unavailable'>('loading');
  const imported = snapshot.source === 'file';
  useEffect(() => {
    let stopped = false;
    void loadVariants().then(data => {
      if (stopped) return;
      setDrafts(data);
      setStatus('local');
    }, () => { if (!stopped) setStatus('unavailable'); });
    return () => { stopped = true; };
  }, []);
  useEffect(() => { setFileDrafts([]); }, [snapshot]);
  const { rows, records } = useMemo(() => variantRecords(snapshot, imported ? fileDrafts : drafts),
    [snapshot, imported, fileDrafts, drafts]);
  async function save(record: VariantRecord, tree?: VariantTree) {
    if (status === 'loading') throw Error('loading');
    if (tree) checkVariantLinks(records, rows, tree);
    const file = imported || status === 'unavailable' ? tree && variantFile(tree, record.base) : await saveVariant(record, tree);
    const update = imported ? setFileDrafts : setDrafts;
    update(previous => [...previous.filter(d => d.root !== record.root), ...(file ? [file] : [])]);
  }
  return { rows, records, save, status: imported ? 'file' as const : status };
}
