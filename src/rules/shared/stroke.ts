import { writeClues, writeAnswers, writeGrowth, type InputView } from '../../rule-kit/shared/actions';
import type { Mark, Location } from '../../rule-kit/shared/profile';
import type { Target } from '../../rule-kit/shared/targets';
import { answerChoices, clueValue } from '../../rule-kit/shared/tools';
import type { CommonInputs } from './context';
import { hit, type Site, type Point } from './sites';

export function startStroke(inputs: CommonInputs, view: InputView, items: Site[],
  field: Location | undefined, erase: boolean) {
  const clues = new Map<Target, Mark>();
  // Compound tools can also move a unique start or finish. Keep these
  // secondary edits private until the entire gesture has been validated.
  const growth = field === 'cells' && inputs.choice.tool === 'growth';
  const draft = field === 'cells' && !growth && !view.mapping.panels ? structuredClone(view.board) : undefined;
  const answers = new Map<Target, number | null>();
  const marks = field ? clues : answers;
  const layout = view.answer.layers.find(item => item.layer === inputs.layer)!;
  const minimum = field ? 0 : Math.min(...answerChoices(view, false, layout).map(([n]) => n));
  const preview: Site[] = [];
  let removing: boolean | undefined;
  let previous: Point | undefined;
  let invalid = false;
  function mark(site?: Site) {
    if (!site || site.locked || invalid) return;
    if (growth) {
      if (site !== preview.at(-1)) preview.push(site);
      return;
    }
    if (marks.has(site.target)) return;
    const { slot, target } = site;
    if (field) {
      const cell = view.mapping.panels?.cells[slot];
      const name = cell?.panel === 'right' ? 'secondCells' : field;
      const before = (draft ?? view.board)[name]?.[cell?.local ?? slot] ?? null;
      const value = erase || removing ? null : clueValue(view, inputs.choice, before, draft);
      if (value === undefined) {
        invalid = true;
        return;
      }
      removing ??= value === null;
      // Do not toggle off marks crossed later in a drawing gesture.
      if (removing || value !== null) {
        if (draft) draft.cells[slot] = value;
        clues.set(target, value);
      }
    } else {
      const value = inputs.answer;
      if (layout.targets.items[slot] !== target || !erase && (!Number.isInteger(value) || value < minimum || value > layout.max)) {
        invalid = true;
        return;
      }
      removing ??= erase || layout.values[slot] === value;
      answers.set(target, removing ? null : value);
    }
    if (marks.has(target)) preview.push(site);
  }
  function move(point: Point) {
    // Pointer events can skip small cells. Sample the segment in drawing units.
    const [x, y] = previous ?? point;
    const dx = point[0] - x, dy = point[1] - y;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 8));
    for (let i = 1; i <= steps; i++) mark(hit(items, [x + i * dx / steps, y + i * dy / steps]));
    previous = point;
  }
  function finish() {
    if (growth) {
      if (preview.length) inputs.reject(!writeGrowth(inputs.session.store, view, preview.map(s => s.target), erase) && !erase);
      return;
    }
    if (!invalid && !marks.size) return;
    if (!invalid && draft) {
      clues.clear();
      draft.cells.forEach((v, i) => {
        if (v !== view.board.cells[i]) clues.set(view.mapping.problem.cells.items[i], v);
      });
      if (!clues.size) return;
    }
    const ok = !invalid && (field
      ? writeClues(inputs.session.store, view, field, clues)
      : writeAnswers(inputs.session.store, view, answers));
    inputs.reject(!ok && !removing);
  }
  return { items, move, mark, preview, finish };
}
