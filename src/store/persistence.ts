/**
 * State Persistence for PuzzleKit
 *
 * Handles saving and loading puzzle state to/from localStorage
 * - Auto-save on state changes (debounced)
 * - Manual save/load
 * - Multiple puzzle slots
 * - Gzip compression for storage efficiency
 */

import { useCallback, useMemo, useSyncExternalStore } from 'react';
import type { GridConfig, PuzzleState, ToolSettings, PuzzleConstraintSettings } from '../types';
import type { SerializedTopology } from '../utils/serialization';
import { compress, decompress } from '../utils/compression';
import { STORE_AUTO_SAVE, clearStoreAutoSave, legacyStoreAutoSave } from '../utils/autoSaveStorage';

// ========================================
// Types
// ========================================

export interface PersistedState {
  version: string;
  grid: GridConfig;
  puzzle: PuzzleState;
  toolSettings?: Partial<ToolSettings>;
  constraintSettings?: PuzzleConstraintSettings;
  topology?: SerializedTopology;
  useTopology?: boolean;
  topologyPreset?: string;
  topologyIntensity?: number;
  metadata?: {
    title?: string;
    author?: string;
    savedAt: string;
    lastModified: string;
  };
}

export interface PuzzleSlot {
  id: string;
  name: string;
  savedAt: string;
  preview?: string; // Thumbnail or description
}

// ========================================
// Constants
// ========================================

const STORAGE_PREFIX = 'puzzlekit_';
const CURRENT_VERSION = '1.0.0';
const SLOT_PREFIX = `${STORAGE_PREFIX}slot_`;
const SLOTS_KEY = `${STORAGE_PREFIX}slots`;
const MAX_SLOTS = 10;

// ========================================
// Persistence Manager
// ========================================

export class PersistenceManager {
  private autoSaveTimeout: ReturnType<typeof setTimeout> | null = null;
  private autoSaveDelay: number = 2000; // 2 seconds debounce
  private listeners = new Set<(slots: PuzzleSlot[]) => void>();
  private autoSaveListeners = new Set<(available: boolean) => void>();
  private autoSaveRevision = 0;

  subscribeAutoSave(listener: (available: boolean) => void): () => void {
    this.autoSaveListeners.add(listener);
    return () => this.autoSaveListeners.delete(listener);
  }

  private cancelPendingAutoSave() {
    this.autoSaveRevision++;
    if (this.autoSaveTimeout !== null) clearTimeout(this.autoSaveTimeout);
    this.autoSaveTimeout = null;
  }

  /**
   * Subscribe to slot list changes
   */
  subscribe(listener: (slots: PuzzleSlot[]) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Check if localStorage is available
   */
  isAvailable(): boolean {
    try {
      // Full storage can still be read and cleared. Writes handle quota errors.
      localStorage.getItem(SLOTS_KEY);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Check if error is a quota exceeded error
   */
  private isQuotaExceededError(error: unknown): boolean {
    return (
      error instanceof DOMException &&
      (error.name === 'QuotaExceededError' ||
        error.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
        error.code === 22)
    );
  }

  /**
   * Emit storage error event for UI to handle
   */
  private emitStorageError(errorType: 'quota' | 'general', dataSize: number): void {
    const event = new CustomEvent('puzzlekit:storage-error', {
      detail: { errorType, dataSize },
    });
    window.dispatchEvent(event);
  }

  /**
   * Save state to a slot (async for compression)
   */
  async saveToSlot(
    slotId: string,
    state: PersistedState,
    name?: string
  ): Promise<boolean> {
    if (!this.isAvailable()) return false;

    try {
      const key = `${SLOT_PREFIX}${slotId}`;
      const data: PersistedState = {
        ...state,
        version: CURRENT_VERSION,
        metadata: {
          ...state.metadata,
          savedAt: new Date().toISOString(),
          lastModified: new Date().toISOString(),
        },
      };

      // Compress and save
      const json = JSON.stringify(data);
      const compressed = await compress(json);

      try {
        localStorage.setItem(key, compressed);
      } catch (storageError) {
        if (this.isQuotaExceededError(storageError)) {
          this.emitStorageError('quota', compressed.length);
          return false;
        }
        throw storageError;
      }

      // Update slots list
      const slots = this.getSlots();
      const existingIndex = slots.findIndex(s => s.id === slotId);
      const slot: PuzzleSlot = {
        id: slotId,
        name: name || `Puzzle ${slotId}`,
        savedAt: new Date().toISOString(),
        preview: this.generatePreview(state),
      };

      if (existingIndex >= 0) {
        slots[existingIndex] = slot;
      } else {
        slots.push(slot);
      }

      // Limit slots
      if (slots.length > MAX_SLOTS) {
        // Remove oldest
        slots.sort((a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime());
        const removed = slots.splice(MAX_SLOTS);
        removed.forEach(s => localStorage.removeItem(`${SLOT_PREFIX}${s.id}`));
      }

      localStorage.setItem(SLOTS_KEY, JSON.stringify(slots));
      this.notifyListeners();

      return true;
    } catch (error) {
      console.error('[PersistenceManager] Failed to save:', error);
      return false;
    }
  }

  /**
   * Load state from a slot (async for decompression)
   */
  async loadFromSlot(slotId: string): Promise<PersistedState | null> {
    if (!this.isAvailable()) return null;

    try {
      const key = `${SLOT_PREFIX}${slotId}`;
      const data = localStorage.getItem(key);
      if (!data) return null;

      // Decompress (handles both compressed and legacy uncompressed)
      const json = await decompress(data);
      const parsed = JSON.parse(json) as PersistedState;
      return this.migrateIfNeeded(parsed);
    } catch (error) {
      console.error('[PersistenceManager] Failed to load:', error);
      return null;
    }
  }

  /**
   * Delete a slot
   */
  deleteSlot(slotId: string): boolean {
    if (!this.isAvailable()) return false;

    try {
      const key = `${SLOT_PREFIX}${slotId}`;
      localStorage.removeItem(key);

      const slots = this.getSlots().filter(s => s.id !== slotId);
      localStorage.setItem(SLOTS_KEY, JSON.stringify(slots));
      this.notifyListeners();

      return true;
    } catch (error) {
      console.error('[PersistenceManager] Failed to delete:', error);
      return false;
    }
  }

  /**
   * Get all saved slots
   */
  getSlots(): PuzzleSlot[] {
    if (!this.isAvailable()) return [];

    try {
      const data = localStorage.getItem(SLOTS_KEY);
      if (!data) return [];
      return JSON.parse(data) as PuzzleSlot[];
    } catch {
      return [];
    }
  }

  /**
   * Auto-save state (debounced, async for compression)
   */
  autoSave(state: PersistedState): void {
    if (!this.isAvailable()) return;

    this.cancelPendingAutoSave();
    const revision = this.autoSaveRevision;

    this.autoSaveTimeout = setTimeout(async () => {
      this.autoSaveTimeout = null;
      try {
        const data: PersistedState = {
          ...state,
          version: CURRENT_VERSION,
          metadata: {
            ...state.metadata,
            lastModified: new Date().toISOString(),
            savedAt: state.metadata?.savedAt || new Date().toISOString(),
          },
        };
        const json = JSON.stringify(data);
        const compressed = await compress(json);

        try {
          // A newer save or a clear may have arrived during compression.
          if (this.autoSaveRevision !== revision) return;
          localStorage.setItem(STORE_AUTO_SAVE, compressed);
          this.autoSaveListeners.forEach(listener => listener(true));
        } catch (storageError) {
          if (this.isQuotaExceededError(storageError)) {
            this.emitStorageError('quota', compressed.length);
            return;
          }
          throw storageError;
        }
      } catch (error) {
        console.error('[PersistenceManager] Auto-save failed:', error);
      }
    }, this.autoSaveDelay);
  }

  /**
   * Load auto-saved state (async for decompression)
   */
  async loadAutoSave(): Promise<PersistedState | null> {
    if (!this.isAvailable()) return null;

    try {
      const data = localStorage.getItem(STORE_AUTO_SAVE) ?? legacyStoreAutoSave();
      if (!data) return null;
      const parsed = JSON.parse(await decompress(data)) as PersistedState;
      if (!parsed?.grid || !parsed.puzzle || 'state' in parsed) return null;
      return this.migrateIfNeeded(parsed);
    } catch (error) {
      console.error('[PersistenceManager] Failed to load auto-save:', error);
      return null;
    }
  }

  /**
   * Clear auto-save
   */
  clearAutoSave(): void {
    this.cancelPendingAutoSave();
    if (!this.isAvailable()) return;

    try {
      clearStoreAutoSave();
      this.autoSaveListeners.forEach(listener => listener(false));
    } catch (error) {
      console.error('[PersistenceManager] Failed to clear auto-save:', error);
    }
  }

  /**
   * Set auto-save delay
   */
  setAutoSaveDelay(ms: number): void {
    this.autoSaveDelay = Math.max(500, ms);
  }

  /**
   * Export state as JSON string
   */
  exportAsJson(state: PersistedState): string {
    const data: PersistedState = {
      ...state,
      version: CURRENT_VERSION,
      metadata: {
        ...state.metadata,
        savedAt: new Date().toISOString(),
        lastModified: new Date().toISOString(),
      },
    };
    return JSON.stringify(data, null, 2);
  }

  /**
   * Import state from JSON string
   */
  importFromJson(json: string): PersistedState | null {
    try {
      const parsed = JSON.parse(json) as PersistedState;
      return this.migrateIfNeeded(parsed);
    } catch (error) {
      console.error('[PersistenceManager] Failed to import:', error);
      return null;
    }
  }

  /**
   * Generate preview text for a puzzle
   */
  private generatePreview(state: PersistedState): string {
    const { grid, puzzle } = state;
    const elementCounts = [
      Object.keys(puzzle.problem.surfaces).length,
      Object.keys(puzzle.problem.lines).length,
      Object.keys(puzzle.problem.numbers).length,
      Object.keys(puzzle.problem.symbols).length,
    ].filter(c => c > 0);

    return `${grid.rows}x${grid.cols} - ${elementCounts.length > 0 ? `${elementCounts.reduce((a, b) => a + b, 0)} elements` : 'Empty'}`;
  }

  /**
   * Migrate old state format if needed
   */
  private migrateIfNeeded(state: PersistedState): PersistedState {
    // Future migrations can be added here
    // For now, just ensure version is set
    return {
      ...state,
      version: state.version || CURRENT_VERSION,
    };
  }

  /**
   * Notify listeners of slot changes
   */
  private notifyListeners(): void {
    const slots = this.getSlots();
    this.listeners.forEach(listener => listener(slots));
  }

  /**
   * Clear this API's autosave and slots. Editor documents and preferences
   * have separate owners on the same origin.
   */
  clearAll(): void {
    this.cancelPendingAutoSave();
    if (!this.isAvailable()) return;

    try {
      clearStoreAutoSave();
      const keys: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && (key === SLOTS_KEY || key.startsWith(SLOT_PREFIX))) {
          keys.push(key);
        }
      }

      keys.forEach(key => localStorage.removeItem(key));
      this.autoSaveListeners.forEach(listener => listener(false));
      this.notifyListeners();
    } catch (error) {
      console.error('[PersistenceManager] Failed to clear all:', error);
    }
  }
}

// Singleton instance
export const persistenceManager = new PersistenceManager();

// ========================================
// Helper hook for React
// ========================================

const emptyStatus = { slots: [] as PuzzleSlot[], hasAutoSave: false };

function observePersistence(manager: PersistenceManager) {
  let snapshot = emptyStatus;
  return {
    getSnapshot: () => snapshot,
    subscribe(notify: () => void) {
      let awaitingInitialSave = true;
      const update = (changes: Partial<typeof snapshot>) => {
        snapshot = { ...snapshot, ...changes };
        notify();
      };
      const unsubscribeSlots = manager.subscribe(slots => update({ slots }));
      const unsubscribeAutoSave = manager.subscribeAutoSave(hasAutoSave => {
        awaitingInitialSave = false;
        update({ hasAutoSave });
      });
      update({ slots: manager.getSlots() });
      manager.loadAutoSave().then(saved => {
        if (awaitingInitialSave) update({ hasAutoSave: saved !== null });
      });
      return () => {
        awaitingInitialSave = false;
        unsubscribeSlots();
        unsubscribeAutoSave();
      };
    },
  };
}

export function usePersistenceStatus(manager: PersistenceManager) {
  const source = useMemo(() => observePersistence(manager), [manager]);
  return useSyncExternalStore(source.subscribe, source.getSnapshot, () => emptyStatus);
}

export function usePersistence(manager: PersistenceManager = persistenceManager) {
  const { slots, hasAutoSave } = usePersistenceStatus(manager);

  const saveToSlot = useCallback(async (slotId: string, state: PersistedState, name?: string) => {
    return manager.saveToSlot(slotId, state, name);
  }, [manager]);

  const loadFromSlot = useCallback(async (slotId: string) => {
    return manager.loadFromSlot(slotId);
  }, [manager]);

  const deleteSlot = useCallback((slotId: string) => {
    return manager.deleteSlot(slotId);
  }, [manager]);

  const loadAutoSave = useCallback(async () => {
    return manager.loadAutoSave();
  }, [manager]);

  const clearAutoSave = useCallback(() => {
    manager.clearAutoSave();
  }, [manager]);

  return {
    slots,
    hasAutoSave,
    saveToSlot,
    loadFromSlot,
    deleteSlot,
    loadAutoSave,
    clearAutoSave,
    exportAsJson: manager.exportAsJson.bind(manager),
    importFromJson: manager.importFromJson.bind(manager),
  };
}
