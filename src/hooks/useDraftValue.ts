import { useState } from 'react';

type Edit<T> = { initial: T; scope: unknown[]; draft: T };

/** A local draft is valid only for its source value and editing target.
 * Drop it before rendering children when either changes. Returning to an
 * earlier value (including undo) must not revive an abandoned draft.
 */
export function useDraftValue<T>(initial: T, ...scope: unknown[]) {
  const [edit, setEdit] = useState<Edit<T> | null>(null);
  const changed = edit !== null && (!Object.is(initial, edit.initial) ||
    scope.length !== edit.scope.length || scope.some((key, i) => !Object.is(key, edit.scope[i])));
  if (changed) setEdit(null);

  function update(draft: T) {
    setEdit(Object.is(initial, draft) ? null : { initial, scope, draft });
  }
  return [edit && !changed ? edit.draft : initial, update] as const;
}
