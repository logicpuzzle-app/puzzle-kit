import { useEffect, useMemo, useState } from 'react';
import { useVariantPreview } from './useVariantPreview';
import { variantDraft, variantFile, type VariantFile, type VariantTree } from '../lib/rule-kit';
import { checkVariantLinks, loadVariants, saveVariant, variantRecords, type VariantRecord } from './variantStore';
import type { RuleSnapshot } from './database';

export function useVariantTrees(snapshot: RuleSnapshot) {
  const [drafts, setDrafts] = useState<VariantFile[]>([]);
  const [fileDrafts, setFileDrafts] = useState<VariantFile[]>([]);
  const [status, setStatus] = useState<'loading' | 'local' | 'unavailable'>('loading');
  const imported = snapshot.source === 'file';
  const preview = useVariantPreview();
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
  const transfer = useMemo(() => {
    const file = !imported && preview.file;
    const target = file && records.get(file.root);
    if (!target) return;
    try {
      const tree = variantDraft(file, target, target.base);
      checkVariantLinks(records, rows, tree);
      return tree;
    } catch { return null; }
  }, [imported, preview.file, rows, records]);
  async function save(record: VariantRecord, tree?: VariantTree) {
    if (status === 'loading') throw Error('loading');
    if (tree) checkVariantLinks(records, rows, tree);
    const file = imported || status === 'unavailable' ? tree && variantFile(tree, record.base) : await saveVariant(record, tree);
    const update = imported ? setFileDrafts : setDrafts;
    update(previous => [...previous.filter(d => d.root !== record.root), ...(file ? [file] : [])]);
  }
  return { rows, records, save, transfer, discard: preview.discard, previewError: preview.failed || transfer === null,
    status: imported ? 'file' as const : status };
}
