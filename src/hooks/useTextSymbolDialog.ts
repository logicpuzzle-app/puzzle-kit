import { useCallback, useState, useRef, useLayoutEffect } from 'react';
import type { TextClickInfo } from '../components/canvas';
import type { TextInputType } from '../components/dialogs';
import type { SymbolElement, ToolSettings, GridConfig } from '../types';
import { toDataLayer } from '../types';
import { getTextSymbolValue } from '../utils/textSymbols';

interface UseTextSymbolDialogOptions {
  addSymbol: (element: Omit<SymbolElement, 'id'>) => string;
  removeSymbol: (id: string) => void;
  toolSettings: ToolSettings;
  grid?: GridConfig;
  topology?: import('../utils/gridTopology').GridTopology | null;
  useTopology?: boolean;
  activeLayer: 'problem' | 'answer' | 'grid' | 'constraint';
}

export function useTextSymbolDialog({
  addSymbol,
  removeSymbol,
  toolSettings,
  activeLayer, grid, topology, useTopology,
}: UseTextSymbolDialogOptions) {
  type Session = Pick<UseTextSymbolDialogOptions, 'grid' | 'topology' | 'useTopology' | 'activeLayer'> & {
    info: TextClickInfo;
  };
  const [session, setSession] = useState<Session | null>(null);
  const active = useRef<Session | null>(null);
  if (session && (session.grid !== grid || session.topology !== topology ||
    session.useTopology !== useTopology || session.activeLayer !== activeLayer)) {
    setSession(null);
  }

  // A submit or close callback can outlive its dialog, even on the same cell.
  useLayoutEffect(() => {
    active.current = session;
    return () => { active.current = null; };
  }, [session]);

  const handleTextClick = useCallback((info: TextClickInfo) => {
    active.current = null;
    setSession({ info, grid, topology, useTopology, activeLayer });
  }, [grid, topology, useTopology, activeLayer]);

  const { existingText, cellId = '', textType = 'alphabet' } = session?.info ?? {};
  const existingType = existingText?.symbolType.split(':', 1)[0].slice(5);
  const type = existingType && ['alphabet', 'hiragana', 'katakana', 'free'].includes(existingType)
    ? existingType : textType;

  const handleTextSubmit = useCallback(
    (data: { value: string; textType: TextInputType }) => {
      if (!session || session !== active.current) return;
      if (existingText && !data.value) {
        removeSymbol(existingText.id);
      } else if (cellId && data.value) {
        addSymbol({
          ...existingText,
          cellId,
          pointType: 'cell',
          symbolType: `text-${data.textType}:${data.value}`,
          size: existingText?.size ?? toolSettings.symbolSize,
          rotation: existingText?.rotation ?? 0,
          color: existingText?.color ?? toolSettings.color,
          layer: existingText?.layer ?? toDataLayer(activeLayer),
        });
      }
    },
    [activeLayer, addSymbol, removeSymbol, existingText, cellId, toolSettings.color, toolSettings.symbolSize, session]
  );

  return {
    handleTextClick,
    dialogProps: {
      isOpen: session !== null,
      onClose: () => {
        if (session !== active.current) return;
        active.current = null;
        setSession(null);
      },
      cellId,
      initialValue: getTextSymbolValue(existingText?.symbolType ?? ''),
      textType: type as TextInputType,
      onSubmit: handleTextSubmit,
    },
  };
}
