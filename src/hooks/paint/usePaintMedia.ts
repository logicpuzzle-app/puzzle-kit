import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist';
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type React from 'react';
import type { GridConfig } from '../../types';
import type { PdfImagePage, TranslateFn } from '../../components/paint/types';
import type { ModalStore } from '../../store/modalStore';

type ModalStoreApi = ModalStore;

type PdfPagePreview = {
  pageNumber: number;
  width: number;
  height: number;
  thumbnail?: string;
  selected: boolean;
};

type UsePaintMediaArgs = {
  t: TranslateFn;
  grid: GridConfig;
  setGrid: (updates: Partial<GridConfig>) => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  showAlert: ModalStoreApi['showAlert'];
};

const MAX_CANVAS_DIMENSIONS = [32767, 16384, 8192];

GlobalWorkerOptions.workerSrc = workerSrc;

type MediaRequest = {
  cancelled: boolean;
  reader?: FileReader;
  task?: PDFDocumentLoadingTask;
  doc?: PDFDocumentProxy;
  render?: RenderTask;
  importing?: boolean;
};

async function renderPdfPage(request: MediaRequest, pageNumber: number, preview: boolean) {
  if (!request.doc) return;
  const page = await request.doc.getPage(pageNumber);
  if (request.cancelled) return;
  const { width, height } = page.getViewport({ scale: 1 });
  const maxDim = preview ? 240 : (
    MAX_CANVAS_DIMENSIONS.find((limit) => width <= limit && height <= limit)
    ?? MAX_CANVAS_DIMENSIONS[MAX_CANVAS_DIMENSIONS.length - 1]
  );
  const viewport = page.getViewport({ scale: Math.min(1, maxDim / Math.max(width, height)) });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const canvasContext = canvas.getContext('2d', { alpha: false });
  if (!canvasContext) throw new Error('PDF canvas unavailable');
  request.render = page.render({ canvasContext, viewport });
  try {
    await request.render.promise;
    if (request.cancelled) return;
    return { width, height, dataUrl: canvas.toDataURL('image/png') };
  } finally {
    request.render = undefined;
  }
}

export const usePaintMedia = ({
  t,
  grid,
  setGrid,
  fileInputRef,
  showAlert,
}: UsePaintMediaArgs) => {
  const active = useRef<MediaRequest | null>(null);
  const [pdfImportOpen, setPdfImportOpen] = useState(false);
  const [pdfPages, setPdfPages] = useState<PdfPagePreview[]>([]);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfImporting, setPdfImporting] = useState(false);
  const [pdfImagePages, setPdfImagePages] = useState<PdfImagePage[]>([]);
  const [pdfPageIndex, setPdfPageIndex] = useState(0);

  const selectedPdfCount = useMemo(() => pdfPages.filter((page) => page.selected).length, [pdfPages]);
  const currentPdfPage = pdfImagePages[pdfPageIndex] ?? null;

  // A single selection owns its reader or worker until replaced, closed or committed.
  const release = useCallback(() => {
    const request = active.current;
    if (!request) return;
    active.current = null;
    request.cancelled = true;
    if (request.reader?.readyState === FileReader.LOADING) request.reader.abort();
    request.render?.cancel();
    // destroy also disposes the document and worker if loading has already finished.
    void request.task?.destroy().catch(() => {
      // A terminated worker can reject teardown after cancellation.
    });
  }, []);

  useEffect(() => release, [release]);

  const closePdfImport = useCallback(() => {
    release();
    setPdfImportOpen(false);
    setPdfLoading(false);
    setPdfImporting(false);
    setPdfPages([]);
  }, [release]);

  const applyImage = useCallback((dataUrl: string, pages: PdfImagePage[]) => {
    setPdfImagePages(pages);
    setPdfPageIndex(0);
    setGrid({
      backgroundImage: dataUrl,
      backgroundOpacity: grid.backgroundOpacity ?? 0.5,
      backgroundFit: 'none',
      backgroundScale: grid.backgroundScale ?? 1,
      backgroundOffsetX: 0,
      backgroundOffsetY: 0,
      backgroundTile: false,
    });
  }, [grid.backgroundOpacity, grid.backgroundScale, setGrid]);

  const pdfError = useCallback(() => {
    const message = t('paint.pdfLoadError', 'Failed to load PDF.');
    showAlert({ title: message, message, variant: 'error' });
  }, [showAlert, t]);

  const handleImageSelect = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;
      event.target.value = '';
      closePdfImport();
      const request: MediaRequest = { cancelled: false };
      active.current = request;

      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        setPdfImportOpen(true);
        setPdfLoading(true);
        try {
          const data = await file.arrayBuffer();
          if (request.cancelled) return;
          request.task = getDocument({ data });
          const doc = await request.task.promise;
          if (request.cancelled) return;
          request.doc = doc;

          const previews: PdfPagePreview[] = [];
          for (let i = 1; i <= doc.numPages; i += 1) {
            const result = await renderPdfPage(request, i, true);
            if (!result || request.cancelled) return;
            const { width, height, dataUrl } = result;
            previews.push({ pageNumber: i, width, height, thumbnail: dataUrl, selected: true });
          }
          setPdfPages(previews);
          setPdfLoading(false);
        } catch {
          if (request.cancelled) return;
          closePdfImport();
          pdfError();
        }
        return;
      }

      const imageError = () => {
        if (request.cancelled) return;
        release();
        const message = t('error.invalidImageFile');
        showAlert({ title: message, message, variant: 'error' });
      };
      if (!file.type.startsWith('image/')) {
        imageError();
        return;
      }
      const reader = new FileReader();
      request.reader = reader;
      reader.onerror = imageError;
      reader.onload = (loadEvent) => {
        if (request.cancelled) return;
        const dataUrl = loadEvent.target?.result;
        if (typeof dataUrl !== 'string') {
          imageError();
          return;
        }
        release();
        applyImage(dataUrl, []);
      };
      reader.readAsDataURL(file);
    },
    [applyImage, closePdfImport, pdfError, release, showAlert, t]
  );

  const handleRemoveImage = useCallback(() => {
    closePdfImport();
    setGrid({
      backgroundImage: undefined,
      backgroundOpacity: undefined,
      backgroundFit: undefined,
      backgroundScale: undefined,
      backgroundTile: undefined,
      backgroundOffsetX: undefined,
      backgroundOffsetY: undefined,
    });
    setPdfImagePages([]);
    setPdfPageIndex(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, [closePdfImport, fileInputRef, setGrid]);

  const handlePdfImport = useCallback(async () => {
    const request = active.current;
    if (!request?.doc || request.importing || pdfLoading) return;
    const selected = pdfPages.filter((page) => page.selected);
    if (selected.length === 0) {
      const message = t('paint.pdfImportEmpty', 'Select at least one page.');
      showAlert({ title: message, message, variant: 'error' });
      return;
    }

    request.importing = true;
    setPdfImporting(true);
    try {
      const images: PdfImagePage[] = [];
      for (const { pageNumber } of selected) {
        const result = await renderPdfPage(request, pageNumber, false);
        if (!result || request.cancelled) return;
        images.push({ pageNumber, dataUrl: result.dataUrl });
      }

      applyImage(images[0].dataUrl, images);
      closePdfImport();
    } catch {
      if (request.cancelled) return;
      request.importing = false;
      setPdfImporting(false);
      pdfError();
    }
  }, [applyImage, closePdfImport, pdfError, pdfLoading, pdfPages, showAlert, t]);

  const togglePdfPage = useCallback((pageNumber: number) => {
    setPdfPages((prev) =>
      prev.map((page) =>
        page.pageNumber === pageNumber ? { ...page, selected: !page.selected } : page
      )
    );
  }, []);

  const selectAllPdfPages = useCallback(() => {
    setPdfPages((prev) => prev.map((page) => ({ ...page, selected: true })));
  }, []);

  const clearPdfPages = useCallback(() => {
    setPdfPages((prev) => prev.map((page) => ({ ...page, selected: false })));
  }, []);

  const handlePdfPageIndexChange = useCallback(
    (index: number) => {
      if (!Number.isInteger(index) || pdfImagePages.length === 0) return;
      const nextIndex = Math.max(0, Math.min(pdfImagePages.length - 1, index));
      setPdfPageIndex(nextIndex);
      const page = pdfImagePages[nextIndex];
      if (page) {
        setGrid({ backgroundImage: page.dataUrl });
      }
    },
    [pdfImagePages, setGrid]
  );

  const handlePdfPageSelect = useCallback(
    (value: number | null) => {
      if (value === null) return;
      handlePdfPageIndexChange(value - 1);
    },
    [handlePdfPageIndexChange]
  );

  return {
    pdfImportOpen,
    pdfPages,
    pdfLoading,
    pdfImporting,
    pdfImagePages,
    pdfPageIndex,
    selectedPdfCount,
    currentPdfPage,
    handleImageSelect,
    handleRemoveImage,
    handlePdfImport,
    togglePdfPage,
    selectAllPdfPages,
    clearPdfPages,
    closePdfImport,
    handlePdfPageIndexChange,
    handlePdfPageSelect,
  };
};
