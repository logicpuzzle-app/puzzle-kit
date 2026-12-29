import { useRef, useState } from 'react';
import { pair } from '../../utils/endpointPairs';
import { type InputView, writeAnswers } from '../../rule-kit/shared/actions';
import { answerChoices } from '../../rule-kit/shared/tools';
import type { CommonInputs } from './context';
import { hit, type Point, type Site } from './sites';

type Pick = { items: Site[]; site: Site; tool: number; erase: boolean; remove: boolean };
type Drag = Pick & { pointer: number };

/** Select the two actual endpoints, never a shared midpoint. The second
 * tap, the end of a drag and keyboard activation all commit one edit. */
export function useMoveInput(inputs: CommonInputs, view: InputView, items: Site[], drawable: boolean) {
  const { answer, erase, problem, session: { store }, reject } = inputs;
  const layout = view.answer.layers.find(entry => entry.layer === inputs.layer)!;
  const { targets, fixed, values } = layout;
  const enabled = !problem && (!!targets.pairs || !!view.mapping.mesh);
  const [selection, select] = useState<Pick>();
  const [hover, setHover] = useState<Site>();
  const active = useRef<Drag | null>(null);
  const valid = (pick?: Pick) => drawable && enabled && pick?.items === items &&
    pick.tool === answer && pick.erase === erase;
  const start = valid(selection) ? selection : undefined;
  // Changing tools twice must not silently reactivate an old endpoint.
  if (selection && !start) {
    select(undefined);
    setHover(undefined);
  }
  const make = (site: Site, remove: boolean): Pick => ({ items, site, tool: answer, erase, remove });

  function cancel() {
    active.current = null;
    select(undefined);
    setHover(undefined);
  }
  function slot(a: Site, b: Site) {
    // A corner shared by three hexagons has one site in this view.
    // Corner offsets are local to these items and never go into a save.
    if (view.mapping.mesh) return view.mapping.mesh.links.get(a.slot)?.get(b.slot);
    return targets.pairs?.get(pair(a.target.id, b.target.id));
  }
  function finish(first: Pick, end: Site, remove: boolean) {
    cancel();
    if (!valid(first) || first.site === end) return;
    const index = slot(first.site, end);
    if (index === undefined || fixed[index] !== null || !items.includes(end)) return reject(true);
    const target = targets.items[index];
    const backwards = target.peer === first.site.target.id;
    const n = layout.lineMode === 'directed' && answer > 0 && backwards ? 3 - answer : answer;
    const next = erase || first.remove || remove || values[index] === n ? null : n;
    if (values[index] !== next)
      reject(!writeAnswers(store, view, new Map([[target, next]])));
  }
  function tap(site: Site, remove: boolean) {
    if (!drawable || !enabled || site.locked) return cancel();
    if (start) return finish(start, site, remove);
    reject(false);
    select(make(site, remove));
  }
  function begin(pointer: number, point: Point, remove: boolean) {
    const site = hit(items, point);
    if (!site || site.locked) return cancel();
    const drag = { ...make(site, remove), pointer };
    active.current = drag;
    // The anchor present before pointer-down distinguishes a tap from
    // a drag. The down target may also be a new starting point.
    if (!start) select(drag);
  }
  function move(pointer: number, point: Point | undefined, released: boolean) {
    const drag = active.current;
    if (!drag || pointer !== drag.pointer) return;
    if (!valid(drag) || !point) return cancel();
    const end = hit(items, point);
    if (!released) {
      setHover(end);
      return;
    }
    active.current = null;
    setHover(undefined);
    if (!end || end.locked) return cancel();
    if (drag.site !== end) return finish(drag, end, drag.remove);
    if (start && start !== drag) return finish(start, end, drag.remove);
    select(make(end, drag.remove));
    reject(false);
  }
  const choices: Site[] = [];
  const marked = new Map<Site, number>();
  const descriptions = new Map<Site, string>();
  if (start) {
    const names = new Map(answerChoices(view, inputs.english, layout));
    for (const site of items) {
      const at = slot(start.site, site);
      if (at === undefined || fixed[at] !== null) continue;
      choices.push(site);
      const n = values[at];
      if ((view.spec.topology === 'pairs' || view.spec.vertexSegments || view.mapping.hex) && n != null) marked.set(site, n);
      const reverse = layout.lineMode === 'directed' && targets.items[at].peer === start.site.target.id;
      const mark = n == null ? undefined : names.get(reverse && n ? 3 - n : n);
      const text = inputs.english ? 'Available endpoint' : '終点候補';
      descriptions.set(site, mark ? text + ' ' + mark : text);
    }
  }
  return { enabled, start: start?.site, choices, descriptions, marked, hover: hover && descriptions.has(hover) ? hover : undefined,
    begin, move, cancel, tap, held: (pointer?: number) => !!active.current && (pointer == null || active.current.pointer === pointer) };
}
