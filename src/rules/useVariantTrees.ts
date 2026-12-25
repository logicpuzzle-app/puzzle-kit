import { useEffect, useMemo, useState } from 'react';
import { useVariantPreview } from './useVariantPreview';
import { variantDraft, variantFile, type VariantFile, type VariantTree } from '../lib/rule-kit';
import { checkVariantLinks, loadVariants, saveVariant, variantRecords, type StoredDraft, type VariantRecord } from './variantStore';
import type { RuleSnapshot } from './database';

export function useVariantTrees(snapshot: RuleSnapshot) {
  const [drafts, setDrafts] = useState<StoredDraft[]>([]);
  // Imports can share the same filename, corpus hash and records. Even the
  // first render of a new file must see only drafts from this exact import.
  const [fileDrafts, setFileDrafts] = useState<{ source: RuleSnapshot; files: VariantFile[] }>();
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
  const { rows, records } = useMemo(() => {
    const files = fileDrafts?.source === snapshot ? fileDrafts.files : [];
    return variantRecords(snapshot, imported ? files : drafts);
  }, [snapshot, imported, fileDrafts, drafts]);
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
    if (!imported && status === 'loading') throw Error('loading');
    if (!imported && status === 'local') {
      setDrafts(await saveVariant(snapshot, record, tree));
      return;
    }
    if (tree) checkVariantLinks(records, rows, tree);
    const file = tree && variantFile(tree, record.base);
    const replace = <T extends StoredDraft>(files: T[]) =>
      [...files.filter(d => d.root !== record.root), ...(file ? [file] : [])];
    if (imported) {
      setFileDrafts(previous => ({
        source: snapshot, files: replace(previous?.source === snapshot ? previous.files : []),
      }));
    } else setDrafts(replace);
  }
  return { rows, records, save, transfer, discard: preview.discard, previewError: preview.failed || transfer === null,
    status: imported ? 'file' as const : status };
}
