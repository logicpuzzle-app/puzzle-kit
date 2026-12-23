import { faceMesh, workspaceFace } from '../../constraints/helpers/faceMesh.js';
import { resizedSheets, sheetModes } from '../../constraints/helpers/clueSheets';
import { listIssue } from '../../constraints/helpers/boardLists';
import { stepsFit } from '../../constraints/helpers/resizeSteps';
import { resizeOutside } from '../../constraints/helpers/resizeOutside';
import { countFits } from '../../constraints/helpers/boardCounts';
import { boardSizes, sizeIssue, type BoardSize } from '../../constraints/helpers/boardBounds';
import { partitionStyle } from '../../constraints/helpers/fixedPartition';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePuzzleStore } from '../../store/puzzleStoreContext';
import type { GridConfig } from '../../types';

const sizeValue = ({ rows, cols }: BoardSize) => rows === cols ? String(rows) : rows + 'x' + cols;

interface GridSettingsDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

export const GridSettingsDialog: React.FC<GridSettingsDialogProps> = ({ isOpen, onClose }) => (
  isOpen ? <GridSettingsForm onClose={onClose} /> : null
);

const GridSettingsForm: React.FC<Pick<GridSettingsDialogProps, 'onClose'>> = ({ onClose }) => {
  const { t, i18n } = useTranslation();
  const messageId = React.useId();
  const state = usePuzzleStore();
  const { grid, setGrid, resizeGrid, currentSchemaId, workspacePartition, workspaceBounds } = state;
  const bounds = currentSchemaId === null ? workspaceBounds : undefined;
  const partition = currentSchemaId === null ? workspacePartition : undefined;
  const bands = state.workspaceGrids && partition && 'across' in partition ? partition : undefined;

  const [draft, setDraft] = useState<{ source: GridConfig; value: GridConfig } | null>(null);
  if (draft && draft.source !== grid) setDraft(null);
  const localGrid = draft?.source === grid ? draft.value : grid;

  const mesh = bounds && workspaceFace(state);
  const meshSize = ({ rows, cols }: BoardSize) => {
    if (!mesh) return;
    const { size, faces } = faceMesh(mesh, rows, cols);
    if (mesh !== 'hex-runs' && mesh !== 'hex-rooms') return t('ruleDb.diagramSize', { size, cells: faces.length });
    return t('ruleDb.hexSize', { side: size, cells: faces.length });
  };
  const sizes = bounds && boardSizes(bounds);
  const issue = bounds && sizeIssue(bounds, localGrid.rows, localGrid.cols);
  const tooMany = !!bounds && !countFits(state.workspaceCount, state.puzzle.problem.ruleParameters, localGrid);
  const losesStep = !!bounds && !issue && !stepsFit(state, localGrid);
  const losesSheet = bounds && !issue && state.workspaceSheets &&
    !resizedSheets(state.workspaceSheets, state.puzzle.problem.ruleParameters?.sheets, grid.rows, localGrid.rows);
  const listError = bounds && !issue && state.workspaceList
    ? listIssue(state.workspaceList, state.puzzle.problem.ruleParameters?.list, localGrid.rows * localGrid.cols)
    : undefined;
  const invalid = !!issue || tooMany || !!listError || !!losesSheet || losesStep || (!!partition && !partitionStyle(partition, localGrid.rows, localGrid.cols));

  const removed = invalid ? 0 : resizeOutside(state, state.puzzle.problem, localGrid).removed;

  const handleChange = (key: keyof GridConfig, value: string | number | boolean) => {
    setDraft(prev => ({
      source: grid,
      value: { ...(prev?.source === grid ? prev.value : grid), [key]: value },
    }));
  };

  const handleNumberChange = (key: keyof GridConfig, value: string) => {
    if (bounds && (key === 'rows' || key === 'cols')) {
      handleChange(key, value === '' ? NaN : Number(value));
      return;
    }
    const num = parseInt(value, 10);
    if (!isNaN(num) && num >= 0) {
      handleChange(key, num);
    }
  };

  const handleApply = () => {
    if (invalid) return;
    // Check if size-related properties changed
    const sizeChanged = localGrid.rows !== grid.rows || localGrid.cols !== grid.cols ||
      localGrid.marginTop !== grid.marginTop || localGrid.marginBottom !== grid.marginBottom ||
      localGrid.marginLeft !== grid.marginLeft || localGrid.marginRight !== grid.marginRight;

    if (sizeChanged) {
      // Use resizeGrid to properly update topology and filter elements on removed cells
      resizeGrid(localGrid);
    } else {
      setGrid(localGrid);
    }
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
    } else if (e.key === 'Enter') {
      handleApply();
    }
  };

  return (
    <div className="fixed inset-0 bg-black/20 flex items-center justify-center z-50 px-2">
      <div
        className="bg-white border border-office-border shadow-lg rounded-sm p-4 min-w-[min(400px,100%)] max-w-full max-h-[80vh] overflow-y-auto"
        onKeyDown={handleKeyDown}
      >
        <h2 className="text-lg font-semibold mb-4 border-b border-office-border pb-2">
          {t('grid.settings')}
        </h2>

        {/* Grid Size */}
        <div className="mb-4">
          <h3 className="text-sm font-medium text-office-text-secondary mb-2">
            {t('grid.size') || 'Size'}
          </h3>
          {sizes ? <select aria-label={t('grid.size')} className="input-office w-full"
            value={issue ? '' : sizeValue(localGrid)} aria-invalid={invalid || undefined}
            aria-describedby={invalid ? messageId : undefined} onChange={e => {
              const size = sizes.find(option => sizeValue(option) === e.target.value);
              if (size) setDraft({ source: grid, value: { ...localGrid, rows: size.rows, cols: size.cols } });
            }}>
            {issue && <option disabled value="">—</option>}
            {sizes.map(size => <option value={sizeValue(size)} key={sizeValue(size)}>{
              mesh ? meshSize(size) : bands?.across === 2 && bands.down === 1
                ? t('grid.twoBoards', { side: size.rows })
                : bands?.across === 2 && bands.down === 2
                  ? t('grid.fourBoards', { side: size.rows / 2 }) : `${size.rows} × ${size.cols}`
            }</option>)}
          </select> : <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-office-text-secondary mb-1">
                {t('grid.rows')}
              </label>
              <input
                type="number"
                className="input-office w-full"
                aria-label={t('grid.rows')}
                value={Number.isNaN(localGrid.rows) ? '' : localGrid.rows}
                onChange={(e) => handleNumberChange('rows', e.target.value)}
                min={bounds?.minSide ?? 1}
                max={bounds?.maxSide ?? 50}
                aria-invalid={invalid || undefined}
                aria-describedby={invalid ? messageId : undefined}
              />
            </div>
            <div>
              <label className="block text-xs text-office-text-secondary mb-1">
                {t('grid.cols')}
              </label>
              <input
                type="number"
                className="input-office w-full"
                aria-label={t('grid.cols')}
                value={Number.isNaN(localGrid.cols) ? '' : localGrid.cols}
                onChange={(e) => handleNumberChange('cols', e.target.value)}
                min={bounds?.minSide ?? 1}
                max={bounds?.maxSide ?? 50}
                aria-invalid={invalid || undefined}
                aria-describedby={invalid ? messageId : undefined}
              />
            </div>
          </div>}
        </div>

        {mesh && mesh !== 'hex-runs' && mesh !== 'hex-rooms' && localGrid.rows !== grid.rows &&
          <p role="status" className="text-sm mb-4">{t('ruleDb.changedDiagram')}</p>}
        {bounds && issue ? <p id={messageId} role="alert" className="text-sm mb-4 text-red-800">
          {sizes ? t('grid.chooseSize') : issue === 'area' ? t('grid.areaLimit', {
            total: (localGrid.rows * localGrid.cols).toLocaleString(i18n.language),
            max: bounds.maxArea.toLocaleString(i18n.language),
          }) : t('grid.sideLimit', { min: bounds.minSide ?? 1, max: bounds.maxSide })}
        </p> : tooMany ? <p id={messageId} role="alert" className="text-sm mb-4 text-red-800">
          {t('grid.countLimit', { max: localGrid.rows * localGrid.cols })}
        </p> : losesSheet ? <p id={messageId} role="alert" className="text-sm mb-4 text-red-800">
          {state.workspaceSheets && t(sheetModes[state.workspaceSheets].resizeError)}
        </p> : listError ? <p id={messageId} role="alert" className="text-sm mb-4 text-red-800">
          {t(listError.message, { ...listError })}
        </p> : losesStep ? <p id={messageId} role="alert" className="text-sm mb-4 text-red-800">
          {t('grid.stepLimit')}
        </p> : partition && <p id={messageId} role={invalid ? 'alert' : 'status'} className="text-sm mb-4">
          {'blockRows' in partition
            ? t('ruleDb.fixedBlockSize', { rows: partition.blockRows, cols: partition.blockCols })
            : t(invalid ? 'grid.invalidPartition' : 'grid.fixedPartition', { down: partition.down, across: partition.across })}
        </p>}

        {removed > 0 && <p role="status" className="text-sm mb-4 text-amber-900">
          {t('grid.removedClues', { count: removed })}
        </p>}

        {!mesh && <>
        {/* Cell Size */}
        <div className="mb-4">
          <label className="block text-xs text-office-text-secondary mb-1">
            {t('grid.cellSize')}
          </label>
          <input
            type="number"
            className="input-office w-24"
            value={localGrid.cellSize}
            onChange={(e) => handleNumberChange('cellSize', e.target.value)}
            min={20}
            max={100}
          />
        </div>

        {/* Margins */}
        <div className="mb-4">
          <h3 className="text-sm font-medium text-office-text-secondary mb-2">
            {t('grid.margin')}
          </h3>
          <div className="grid grid-cols-4 gap-2">
            <div>
              <label className="block text-xs text-office-text-secondary mb-1">
                {t('grid.marginTop')}
              </label>
              <input
                type="number"
                className="input-office w-full"
                value={localGrid.marginTop}
                onChange={(e) => handleNumberChange('marginTop', e.target.value)}
                min={0}
                max={10}
              />
            </div>
            <div>
              <label className="block text-xs text-office-text-secondary mb-1">
                {t('grid.marginBottom')}
              </label>
              <input
                type="number"
                className="input-office w-full"
                value={localGrid.marginBottom}
                onChange={(e) => handleNumberChange('marginBottom', e.target.value)}
                min={0}
                max={10}
              />
            </div>
            <div>
              <label className="block text-xs text-office-text-secondary mb-1">
                {t('grid.marginLeft')}
              </label>
              <input
                type="number"
                className="input-office w-full"
                value={localGrid.marginLeft}
                onChange={(e) => handleNumberChange('marginLeft', e.target.value)}
                min={0}
                max={10}
              />
            </div>
            <div>
              <label className="block text-xs text-office-text-secondary mb-1">
                {t('grid.marginRight')}
              </label>
              <input
                type="number"
                className="input-office w-full"
                value={localGrid.marginRight}
                onChange={(e) => handleNumberChange('marginRight', e.target.value)}
                min={0}
                max={10}
              />
            </div>
          </div>
        </div>

        {/* Grid Type */}
        {!bounds && !partition && <div className="mb-4">
          <label className="block text-xs text-office-text-secondary mb-1">
            {t('grid.type') || 'Grid Type'}
          </label>
          <div className="flex gap-1 flex-wrap">
            {(['square', 'hex', 'triangle', 'pyramid'] as const).map((type) => (
              <button
                key={type}
                type="button"
                className={`px-3 py-1 text-xs border rounded-sm transition-colors ${
                  localGrid.gridType === type
                    ? 'bg-office-accent text-white border-office-accent'
                    : 'bg-white border-office-border hover:bg-office-ribbon-hover'
                }`}
                onClick={() => handleChange('gridType', type)}
              >
                {t(`grid.type.${type}`) || type.charAt(0).toUpperCase() + type.slice(1)}
              </button>
            ))}
          </div>
        </div>}

        {/* Grid Style */}
        {!partition && <div className="mb-4">
          <label className="block text-xs text-office-text-secondary mb-1">
            {t('grid.style')}
          </label>
          <div className="flex gap-1 flex-wrap">
            {(['normal', 'thick', 'sudoku', 'dots', 'dashed'] as const).map((style) => (
              <button
                key={style}
                type="button"
                className={`px-3 py-1 text-xs border rounded-sm transition-colors ${
                  localGrid.gridStyle === style
                    ? 'bg-office-accent text-white border-office-accent'
                    : 'bg-white border-office-border hover:bg-office-ribbon-hover'
                }`}
                onClick={() => handleChange('gridStyle', style)}
              >
                {t(`grid.style.${style}`)}
              </button>
            ))}
          </div>
        </div>}

        {/* Frame Style */}
        <div className="mb-4">
          <label className="block text-xs text-office-text-secondary mb-1">
            {t('grid.frame')}
          </label>
          <div className="flex gap-1 flex-wrap">
            {(['normal', 'thick', 'double', 'none'] as const).map((style) => (
              <button
                key={style}
                type="button"
                className={`px-3 py-1 text-xs border rounded-sm transition-colors ${
                  localGrid.frameStyle === style
                    ? 'bg-office-accent text-white border-office-accent'
                    : 'bg-white border-office-border hover:bg-office-ribbon-hover'
                }`}
                onClick={() => handleChange('frameStyle', style)}
              >
                {t(`grid.frame.${style}`)}
              </button>
            ))}
          </div>
        </div>

        {/* Colors */}
        <div className="mb-4">
          <h3 className="text-sm font-medium text-office-text-secondary mb-2">
            {t('panel.colors')}
          </h3>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-office-text-secondary mb-1">
                {t('grid.backgroundColor')}
              </label>
              <input
                type="color"
                className="w-full h-8 cursor-pointer border border-office-border rounded"
                value={localGrid.backgroundColor}
                onChange={(e) => handleChange('backgroundColor', e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs text-office-text-secondary mb-1">
                {t('grid.gridColor')}
              </label>
              <input
                type="color"
                className="w-full h-8 cursor-pointer border border-office-border rounded"
                value={localGrid.gridColor}
                onChange={(e) => handleChange('gridColor', e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs text-office-text-secondary mb-1">
                {t('grid.frameColor')}
              </label>
              <input
                type="color"
                className="w-full h-8 cursor-pointer border border-office-border rounded"
                value={localGrid.frameColor}
                onChange={(e) => handleChange('frameColor', e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Show Grid Toggle */}
        <div className="mb-4">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              disabled={!!partition}
              checked={localGrid.showGrid}
              onChange={(e) => handleChange('showGrid', e.target.checked)}
              className="w-4 h-4"
            />
            <span className="text-sm">{t('view.showGrid')}</span>
          </label>
        </div>

        </>}

        {/* Action buttons */}
        <div className="flex gap-2 justify-end border-t border-office-border pt-3">
          <button type="button" className="btn-office" onClick={onClose}>
            {t('action.cancel')}
          </button>
          <button type="button" className="btn-office-primary disabled:opacity-50 disabled:cursor-not-allowed" disabled={invalid} onClick={handleApply}>
            {t('action.apply')}
          </button>
        </div>
      </div>
    </div>
  );
};
